using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Channels;
using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Infrastructure.Services.Backups;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Infrastructure.Services.Restore;

/// <summary>What a restore needs from the running server.</summary>
public interface IRestoreHost
{
    Task<User?> FindAdminAsync(Guid id, CancellationToken ct);

    /// <summary>What the server does to its database at start, and the admin who restores keeps their account.</summary>
    Task UpgradeAsync(User admin, CancellationToken ct);

    /// <summary>Lets go of what is remembered about the database: connections, caches, live sessions.</summary>
    void Forget(bool dataReplaced);
}

public sealed class RestoreOptions
{
    public string InfluxOrg { get; init; } = "TurnOne";
    /// <summary>How long running requests get before they are cut.</summary>
    public TimeSpan RequestGrace { get; init; } = TimeSpan.FromSeconds(5);
    /// <summary>How long background work gets to finish.</summary>
    public TimeSpan WorkLimit { get; init; } = TimeSpan.FromSeconds(60);
    /// <summary>How long a start waits for another server that is restoring the same database.</summary>
    public TimeSpan HoldLimit { get; init; } = TimeSpan.FromMinutes(10);
    public TimeSpan HoldRetry { get; init; } = TimeSpan.FromSeconds(2);
}

public enum RestoreStartOutcome { Accepted, NotFound, BadParts, Conflict }

public sealed record RestoreStart(RestoreStartOutcome Outcome, RestoreJobDto? Job = null, string? Problem = null);

/// <summary>A restore that was accepted and waits to be run. It holds the backups and the zip.</summary>
public sealed class RestoreRun
{
    public required IDisposable Reservation { get; init; }
    public required FileStream Zip { get; init; }
    public required RestoreRecord Record { get; init; }
    public required IReadOnlyList<string> Parts { get; init; }
    public required bool SafetyBackup { get; init; }
    public required string CreatedBy { get; init; }
}

/// <summary>
/// Restores a backup into the running server, one at a time. The old data is moved aside, not dropped, until
/// the new data is in and up to date, so anything that goes wrong puts it back.
/// </summary>
public sealed class RestoreService
{
    private const long SpareBytes = 256L << 20;
    private const string Stopped = "The server stopped during the restore.";

    private readonly BackupOptions _backupOptions;
    private readonly RestoreOptions _options;
    private readonly IBackupsForRestore _backups;
    private readonly IPostgresTools _pgTools;
    private readonly DumpCheck _dumpCheck;
    private readonly IRestoreDatabase _database;
    private readonly IInfluxBuckets _buckets;
    private readonly IToolRunner _tools;
    private readonly IRestoreHost _host;
    private readonly MaintenanceGate _gate;
    private readonly RestoreStore _store;
    private readonly TimeProvider _time;
    private readonly ILogger<RestoreService> _logger;
    private readonly UploadsSwap _uploads;

    private readonly Channel<RestoreRun> _queue = Channel.CreateUnbounded<RestoreRun>();
    private readonly object _lock = new();
    private RestoreRecord? _record;
    private bool _running;
    private bool _databaseStuck;
    private bool _filesStuck;
    private volatile RawToUndo? _rawStuck;
    /// <summary>Finished restores found at start, whose old buckets can go.</summary>
    private readonly List<string> _finishedAtStart = new();

    /// <summary>A switch of InfluxDB buckets that has to be taken back once it answers.</summary>
    private sealed record RawToUndo(string Id, IReadOnlyCollection<string> Added);

    public RestoreService(
        BackupOptions backupOptions, RestoreOptions options, IBackupsForRestore backups, IRestoreDatabase database,
        IInfluxBuckets buckets, IToolRunner tools, IPostgresTools pgTools, DumpCheck dumpCheck, IRestoreHost host, MaintenanceGate gate, RestoreStore store,
        TimeProvider time, ILogger<RestoreService> logger)
    {
        _backupOptions = backupOptions;
        _options = options;
        _backups = backups;
        _database = database;
        _buckets = buckets;
        _tools = tools;
        _pgTools = pgTools;
        _dumpCheck = dumpCheck;
        _host = host;
        _gate = gate;
        _store = store;
        _time = time;
        _logger = logger;
        _uploads = new UploadsSwap(backupOptions.UploadsDirectory);
        _record = store.Read();
    }

    public ChannelReader<RestoreRun> Queue => _queue.Reader;

    /// <summary>The InfluxDB buckets still have to be put back; Turn One stays closed until then.</summary>
    public bool IsRawStuck => _rawStuck != null;

    private DateTime Now => _time.GetUtcNow().UtcDateTime;
    private string Root => Path.GetFullPath(_backupOptions.Directory);
    private static string Short(string id) => id[..8];
    private string WorkFolder(string id) => Path.Combine(Root, "restore-" + Short(id));

    public RestoreJobDto? Find(string id)
    {
        lock (_lock) return _record?.Job.Id == id ? Copy(_record.Job) : null;
    }

    public RestoreJobDto? Latest()
    {
        lock (_lock) return _record == null ? null : Copy(_record.Job);
    }

    private RestoreJobDto Copy(RestoreJobDto job)
    {
        var copy = JsonSerializer.Deserialize<RestoreJobDto>(JsonSerializer.Serialize(job))!;
        copy.IsClosed = _gate.IsClosed;
        return copy;
    }

    // ---- accepting one ----

    public RestoreStart Start(string backupId, IReadOnlyList<string> parts, bool safetyBackup, Guid adminId, string createdBy)
    {
        var backup = BackupStore.IsId(backupId) ? _backups.Find(backupId) : null;
        if (backup == null) return new(RestoreStartOutcome.NotFound, Problem: "There is no such backup.");
        if (backup.State != BackupStates.Ready) return Conflict("This backup isn't ready.");
        if (parts.Count == 0 || parts.Any(p => !BackupPartIds.All.Contains(p)))
            return new(RestoreStartOutcome.BadParts, Problem: "Choose what to restore: postgres, influx or uploads.");
        if (parts.FirstOrDefault(p => backup.Parts.All(b => b.Id != p || b.State != BackupStates.Done)) is { } missing)
            return new(RestoreStartOutcome.BadParts, Problem: $"This backup doesn't have {missing}.");
        if (!backup.Restore.IsPossible) return Conflict(backup.Restore.Problem ?? "This backup can't be restored here.");

        lock (_lock)
        {
            if (_databaseStuck || _filesStuck || IsRawStuck)
                return Conflict("The last restore hasn't been put back yet. Restart the server and look at its log.");
            if (_running) return Conflict("A restore is already running.");
            var reservation = _backups.TryReserve();
            if (reservation == null) return Conflict("A backup is being made, copied or checked. Try again when it is done.");

            FileStream? zip = null;
            var accepted = false;
            try
            {
                zip = _backups.OpenZip(backupId);
                if (zip == null) return Conflict("This backup isn't ready.");
                string? noRoom;
                try { noRoom = WhyNoRoom(zip, parts, safetyBackup); }
                catch (InvalidDataException) { return Conflict("The backup file is damaged."); }
                if (noRoom != null) return Conflict(noRoom);

                var record = new RestoreRecord
                {
                    StartedBy = adminId,
                    Job = new RestoreJobDto
                    {
                        Id = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant(),
                        BackupId = backupId,
                        State = RestoreStates.Running,
                        Step = safetyBackup ? RestoreSteps.Saving : RestoreSteps.Checking,
                        Parts = BackupPartIds.All.Where(parts.Contains).Select(p => new RestorePartDto { Id = p }).ToList(),
                        StartedAt = Now,
                    },
                };
                _store.Save(record);
                _record = record;
                _running = true;
                accepted = true;
                _queue.Writer.TryWrite(new RestoreRun
                {
                    Reservation = reservation, Zip = zip, Record = record, Parts = parts.ToList(),
                    SafetyBackup = safetyBackup, CreatedBy = createdBy,
                });
                _logger.LogInformation("Restore {JobId} of backup {BackupId} ({Parts}) started by user {UserId}",
                    record.Job.Id, backupId, string.Join(", ", parts), adminId);
                return new(RestoreStartOutcome.Accepted, Copy(record.Job));
            }
            finally
            {
                if (!accepted)
                {
                    zip?.Dispose();
                    reservation.Dispose();
                }
            }
        }

        static RestoreStart Conflict(string problem) => new(RestoreStartOutcome.Conflict, Problem: problem);
    }

    private string? WhyNoRoom(FileStream zip, IReadOnlyList<string> parts, bool safetyBackup)
    {
        long work = safetyBackup ? zip.Length : 0, files = 0;
        using (var archive = new ZipArchive(zip, ZipArchiveMode.Read, leaveOpen: true))
            foreach (var entry in archive.Entries)
            {
                if (entry.FullName == RestoreArchive.Dump && parts.Contains(BackupPartIds.Postgres)
                    || entry.FullName.StartsWith(RestoreArchive.InfluxFolder) && parts.Contains(BackupPartIds.Influx))
                    work += entry.Length;
                else if (entry.FullName.StartsWith(RestoreArchive.UploadsFolder) && parts.Contains(BackupPartIds.Uploads))
                    files += entry.Length;
            }
        zip.Position = 0;

        return Check(Root, work) ?? (parts.Contains(BackupPartIds.Uploads) ? Check(_backupOptions.UploadsDirectory, files) : null);

        string? Check(string folder, long bytes)
        {
            var needed = bytes + SpareBytes;
            return _backupOptions.FreeSpace(folder) is { } free && free < needed
                ? $"A restore needs about {Megabytes(needed)} MB free and the server has {Megabytes(free)} MB."
                : null;
        }

        static long Megabytes(long bytes) => bytes >> 20;
    }

    // ---- running one ----

    /// <summary>What has been changed so far, and so has to be put back.</summary>
    private sealed class Progress
    {
        public bool Closed;
        public IReadOnlyDictionary<string, long>? RowsBefore;
        public bool Moved;
        public bool FilesSwitched;
        public bool RawStaged;
        public string? Part;
    }

    public async Task RunAsync(RestoreRun run, CancellationToken stopping)
    {
        var record = run.Record;
        var id = record.Job.Id;
        var progress = new Progress();
        IAsyncDisposable? hold = null;
        try
        {
            hold = await _database.TryHoldAsync(stopping)
                ?? throw new RestoreRefusedException("Another Turn One server is restoring this database right now.");
            using var zip = new ZipArchive(run.Zip, ZipArchiveMode.Read, leaveOpen: true);
            await RunStepsAsync(run, zip, progress, stopping);
        }
        catch (UnknownEndException ex)
        {
            // Neither going on nor going back is safe. The next start reads from the database which it was.
            _databaseStuck = true;
            _logger.LogError("Restore {JobId}: the database stopped answering while it was made final. {Error}",
                id, BackupText.Redact(ex.ToString(), _backupOptions));
            Update(record, job =>
            {
                job.State = RestoreStates.Failed;
                job.Step = null;
                job.IsChanged = true;
                job.Problem = "The database stopped answering at the last moment, so Turn One stays closed. Restart the server when the database is back: it knows which data to keep.";
                job.FinishedAt = Now;
            });
        }
        catch (Exception ex)
        {
            _logger.LogError("Restore {JobId} failed at {Step}. {Error}",
                id, record.Job.Step, BackupText.Redact(ex.ToString(), _backupOptions));
            if (!record.Committed)
                await GoBackAsync(record, progress, stopping.IsCancellationRequested ? Stopped : Explain(ex));
        }
        finally
        {
            run.Zip.Dispose();
            TryDelete(WorkFolder(id));
            lock (_lock) _running = false;
            run.Reservation.Dispose();
            if (hold != null)
            {
                try { await hold.DisposeAsync(); }
                catch (Exception ex) { _logger.LogWarning(ex, "Restore {JobId}: letting go of the database failed", id); }
            }
        }
    }

    /// <summary>The database went away while the restore was made final, so nobody knows whether it was.</summary>
    private sealed class UnknownEndException : Exception
    {
        public UnknownEndException(Exception inner) : base(inner.Message, inner) { }
    }

    private async Task CommitDatabaseAsync(string id)
    {
        try
        {
            await _database.CommitAsync(id, CancellationToken.None);
        }
        catch (Exception ex)
        {
            // The answer can be lost on its way back: the names in the database tell.
            _logger.LogWarning("Restore {JobId}: no answer while it was made final. {Error}", id, BackupText.Redact(ex.Message, _backupOptions));
            for (var tries = 0; ; tries++)
            {
                try
                {
                    var left = await _database.FindAsideAsync(CancellationToken.None);
                    if (left.Finished.Contains(id)) return;
                    throw new RestoreRefusedException("The database refused to make the restore final.");
                }
                catch (Exception lost) when (lost is not RestoreRefusedException)
                {
                    if (tries >= 15) throw new UnknownEndException(lost);
                    await Task.Delay(_options.HoldRetry);
                }
            }
        }
    }

    /// <summary>Old data that an earlier restore couldn't remove goes first: nothing is ever put on top of it.</summary>
    private async Task RemoveEarlierAsync(CancellationToken ct)
    {
        foreach (var earlier in (await _database.FindAsideAsync(ct)).Finished)
            await Quietly(earlier, "the old database", () => _database.DropOldAsync(earlier, ct));
        if (!(await _database.FindAsideAsync(ct)).IsNothing)
            throw new RestoreRefusedException(
                "The old data of an earlier restore is still in the database and couldn't be removed, so nothing was restored. The server log says why.");
    }

    private async Task RunStepsAsync(RestoreRun run, ZipArchive zip, Progress progress, CancellationToken ct)
    {
        var record = run.Record;
        var id = record.Job.Id;
        var work = WorkFolder(id);
        bool postgres = run.Parts.Contains(BackupPartIds.Postgres),
            influx = run.Parts.Contains(BackupPartIds.Influx),
            uploads = run.Parts.Contains(BackupPartIds.Uploads);

        if (run.SafetyBackup)
        {
            Step(record, RestoreSteps.Saving);
            BackupDto saved;
            try { saved = await _backups.MakeSafetyBackupAsync(run.Parts, run.CreatedBy, ct); }
            catch (InvalidOperationException ex) { throw new RestoreRefusedException(ex.Message); }
            Update(record, job => job.SafetyBackupId = saved.State == BackupStates.Ready ? saved.Id : null);
            if (saved.State != BackupStates.Ready || !saved.IsComplete)
                throw new RestoreRefusedException("The backup of what is here now failed, so nothing was restored.");
        }

        Step(record, RestoreSteps.Checking);
        var manifest = await RestoreArchive.CheckAsync(zip, ct);
        var dump = Path.Combine(work, RestoreArchive.Dump);
        var useList = Path.Combine(work, "use-list");
        var pgRestore = "";
        if (postgres)
        {
            await RemoveEarlierAsync(ct);
            var entry = zip.GetEntry(RestoreArchive.Dump)
                ?? throw new RestoreRefusedException("The backup has no database dump.");
            await RestoreArchive.ExtractAsync(entry, dump, ct);
            // Also for backups made here: after going back to an older build their schema can be the newer one.
            var verdict = await _dumpCheck.CheckAsync(() => File.OpenRead(dump), ct);
            if (verdict.Problem != null) throw new RestoreRefusedException(verdict.Problem);
            pgRestore = await PickPgRestoreAsync(manifest, ct);
            await File.WriteAllTextAsync(useList, PgRestore.UseList(await ListDumpAsync(pgRestore, dump, ct)), ct);
        }

        Step(record, RestoreSteps.Preparing);
        var buckets = new List<string>();
        if (influx)
        {
            Part(record, progress, BackupPartIds.Influx);
            var folder = Path.Combine(work, "influx");
            await RestoreArchive.ExtractInfluxAsync(zip, folder, ct);
            var existing = (await _buckets.ListAsync(ct)).Select(b => b.Name).ToHashSet();
            progress.RawStaged = true;
            foreach (var (bucket, org) in InfluxSwap.ReadBackup(folder, _options.InfluxOrg))
            {
                await RestoreBucketAsync(folder, bucket, org, Short(id), ct);
                buckets.Add(bucket);
                if (!existing.Contains(bucket)) record.AddedBuckets.Add(bucket);
            }
        }
        if (uploads)
        {
            Part(record, progress, BackupPartIds.Uploads);
            var skipped = await _uploads.StageAsync(Short(id),
                zip.Entries.Where(e => e.FullName.StartsWith(RestoreArchive.UploadsFolder, StringComparison.Ordinal)), ct);
            if (skipped > 0)
                _logger.LogWarning("Restore {JobId}: {Count} file(s) in the backup aren't images and were left out", id, skipped);
        }
        progress.Part = null;

        progress.Closed = true;
        _logger.LogInformation("Restore {JobId}: closing Turn One", id);
        if (!await _gate.CloseAsync(_options.RequestGrace, _options.WorkLimit, ct))
            throw new RestoreRefusedException("Turn One was still busy, so nothing was restored. Try again later.");

        User? admin = null;
        if (postgres)
        {
            Step(record, RestoreSteps.Accounts);
            Part(record, progress, BackupPartIds.Postgres);
            admin = await _host.FindAdminAsync(record.StartedBy, ct)
                ?? throw new RestoreRefusedException("Your account couldn't be read, so nothing was restored.");
            progress.RowsBefore = await _database.CountRowsAsync(ct);
            // Set before the move: it is one transaction, and if its answer is lost the schema tells.
            progress.Moved = true;
            await _database.MoveAsideAsync(id, ct);
            _logger.LogInformation("Restore {JobId}: the old database is aside", id);

            await RunPgRestoreAsync(pgRestore, useList, dump, ct);
            CompareRows(manifest, await _database.CountRowsAsync(ct));
            _logger.LogInformation("Restore {JobId}: the database is in, bringing it up to date", id);
            _host.Forget(false);
            await _host.UpgradeAsync(admin, ct);
            Done(record, BackupPartIds.Postgres);
            progress.Part = null;
        }

        if (influx)
        {
            Step(record, RestoreSteps.Raw);
            Part(record, progress, BackupPartIds.Influx);
            // While InfluxDB doesn't answer, nothing there has been touched.
            await _buckets.ListAsync(ct);
            lock (_lock)
            {
                record.RawSwitchStarted = true;
                _store.Save(record);
            }
            await InfluxSwap.SwitchAsync(_buckets, Short(id), buckets, ct);
            Done(record, BackupPartIds.Influx);
            progress.Part = null;
            _logger.LogInformation("Restore {JobId}: InfluxDB is switched", id);
        }

        if (uploads)
        {
            Step(record, RestoreSteps.Files);
            Part(record, progress, BackupPartIds.Uploads);
            progress.FilesSwitched = true;
            _uploads.Switch(Short(id));
            Done(record, BackupPartIds.Uploads);
            progress.Part = null;
            _logger.LogInformation("Restore {JobId}: the files are switched", id);
        }

        Step(record, RestoreSteps.Finishing);
        ct.ThrowIfCancellationRequested();
        // From here on the new data stays: what is left is removing the old. With the accounts in it the
        // database says so itself, and the job file repeats it.
        var isNoted = true;
        if (postgres)
        {
            _store.RejectTokensBefore(Now);
            await CommitDatabaseAsync(id);
        }
        lock (_lock)
        {
            record.Committed = true;
            try { _store.Save(record); }
            catch (Exception ex) when (postgres)
            {
                isNoted = false;
                _logger.LogError(ex, "Restore {JobId}: the job file couldn't be written. The old database is removed at the next start", id);
            }
            catch
            {
                record.Committed = false;
                throw;
            }
        }
        try { _host.Forget(postgres); }
        catch (Exception ex) { _logger.LogError(ex, "Restore {JobId}: what was cached couldn't be dropped. Restart the server", id); }
        Update(record, job =>
        {
            job.State = RestoreStates.Done;
            job.Step = null;
            job.IsChanged = true;
            job.MustSignIn = postgres;
            job.FinishedAt = Now;
        });
        _gate.Open(dataReplaced: postgres);
        _logger.LogInformation("Restore {JobId} of backup {BackupId} done", id, record.Job.BackupId);

        await Quietly(id, "the old database", () => postgres && isNoted ? _database.DropOldAsync(id, CancellationToken.None) : Task.CompletedTask);
        await Quietly(id, "the old InfluxDB buckets",
            () => influx ? InfluxSwap.RemoveOldAsync(_buckets, Short(id), CancellationToken.None) : Task.CompletedTask);
        await Quietly(id, "the old files", () =>
        {
            _uploads.Remove(Short(id));
            return Task.CompletedTask;
        });
    }

    private async Task GoBackAsync(RestoreRecord record, Progress progress, string problem)
    {
        var id = record.Job.Id;
        var changed = false;
        var ct = CancellationToken.None;

        if (progress.FilesSwitched)
        {
            try { _uploads.Undo(Short(id)); }
            catch (Exception ex)
            {
                _filesStuck = true;
                _logger.LogError(ex, "Restore {JobId}: the old files couldn't be put back", id);
            }
        }
        if (record.RawSwitchStarted)
        {
            try
            {
                await InfluxSwap.UndoAsync(_buckets, Short(id), record.AddedBuckets, ct);
                record.RawSwitchStarted = false;
            }
            catch (Exception ex)
            {
                _rawStuck = new RawToUndo(Short(id), record.AddedBuckets);
                _logger.LogError("Restore {JobId}: InfluxDB couldn't be switched back. {Error}",
                    id, BackupText.Redact(ex.Message, _backupOptions));
            }
        }
        if (progress.Moved)
        {
            try
            {
                if ((await _database.FindAsideAsync(ct)).Unfinished.Contains(id)) await _database.MoveBackAsync(id, ct);
                var after = await _database.CountRowsAsync(ct);
                var before = progress.RowsBefore!;
                if (after.Count != before.Count || before.Any(t => !after.TryGetValue(t.Key, out var n) || n != t.Value))
                {
                    changed = true;
                    _logger.LogError("Restore {JobId}: the database doesn't have the rows it had", id);
                }
            }
            catch (Exception ex)
            {
                _databaseStuck = true;
                _logger.LogError("Restore {JobId}: the old database couldn't be put back. {Error}",
                    id, BackupText.Redact(ex.ToString(), _backupOptions));
            }
        }
        if (progress.RawStaged && !IsRawStuck)
            await Quietly(id, "the restored InfluxDB copies", () => RemoveNewBucketsAsync(id, ct));
        if (!_filesStuck)
            await Quietly(id, "the new files", () =>
            {
                _uploads.Remove(Short(id));
                return Task.CompletedTask;
            });

        try { _host.Forget(false); }
        catch (Exception ex) { _logger.LogError(ex, "Restore {JobId}: what was cached couldn't be dropped", id); }

        var stuck = _databaseStuck || _filesStuck || IsRawStuck;
        if (!changed && !stuck) DiscardSafetyBackup(record);
        Update(record, job =>
        {
            foreach (var part in job.Parts)
                if (part.Id == progress.Part) part.State = RestoreStates.Failed;
                else if (part.State is RestoreStates.Running or RestoreStates.Done) part.State = RestoreStates.Undone;
            job.State = RestoreStates.Failed;
            job.Step = null;
            job.IsChanged = changed || stuck;
            job.Problem = stuck
                ? problem + " Not everything could be put back, so Turn One stays closed. " +
                  (IsRawStuck && !_databaseStuck && !_filesStuck
                      ? "It tries again while InfluxDB can't be reached."
                      : "Restart the server to try again; its log says what happened.")
                : problem;
            job.FinishedAt = Now;
        });
        if (!stuck && progress.Closed)
        {
            _gate.Open(dataReplaced: false);
            _logger.LogInformation("Restore {JobId}: everything is as it was and Turn One is open", id);
        }
    }

    /// <summary>It holds what is there anyway, and would push out one that is the only way back.</summary>
    private void DiscardSafetyBackup(RestoreRecord record)
    {
        if (record.Job.SafetyBackupId is not { } safety) return;
        try { _backups.DiscardSafetyBackup(safety); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Restore {JobId}: its safety backup couldn't be removed", record.Job.Id);
            return;
        }
        Update(record, job => job.SafetyBackupId = null);
    }

    private async Task RemoveNewBucketsAsync(string id, CancellationToken ct)
    {
        foreach (var bucket in await _buckets.ListAsync(ct))
            if (bucket.Name.EndsWith($"__new_{Short(id)}", StringComparison.Ordinal))
                await _buckets.DeleteAsync(bucket.Id, ct);
    }

    // ---- after a restart ----

    /// <summary>
    /// Before the migrations: a restore the server died in is put back, and what a finished one left is removed.
    /// The database says which it is. Throws when it can't be put right, so the server doesn't start on half of one.
    /// </summary>
    public async Task RecoverAsync(CancellationToken ct)
    {
        await using var hold = await WaitForHoldAsync(ct);
        // Only now: while this one waited, another server may have finished what the file spoke of.
        lock (_lock) _record = _store.Reload();
        var left = await _database.FindAsideAsync(ct);
        if (left.Unfinished.Count > 1)
            throw new InvalidOperationException(
                $"The database holds the old data of {left.Unfinished.Count} unfinished restores ({NpgsqlRestoreDatabase.SchemaPrefix}*), and which one to put back can't be told.");

        var record = _record;
        if (record != null && left.Finished.Contains(record.Job.Id)) record.Committed = true;
        if (record != null && left.Unfinished.Contains(record.Job.Id)) record.Committed = false;

        foreach (var id in left.Unfinished)
        {
            _logger.LogWarning("Restore {JobId} didn't finish: putting the old database back", id);
            await _database.MoveBackAsync(id, ct);
        }

        RecoverFiles(record, left);
        foreach (var id in left.Finished)
        {
            _finishedAtStart.Add(Short(id));
            await Quietly(id, "the old database", () => _database.DropOldAsync(id, ct));
        }

        if (Directory.Exists(Root))
            foreach (var folder in Directory.GetDirectories(Root, "restore-*"))
                TryDelete(folder);

        if (record is { RawSwitchStarted: true, Committed: false })
            _rawStuck = new RawToUndo(Short(record.Job.Id), record.AddedBuckets);
        else if (left.Unfinished.Count == 1 && left.Unfinished[0] != record?.Job.Id && _backupOptions.InfluxToken.Length > 0)
            _rawStuck = new RawToUndo(Short(left.Unfinished[0]), Array.Empty<string>()); // the job file is gone: look
        if (IsRawStuck || _filesStuck) _gate.Close();

        if (record == null) return;
        if (record.Job.State != RestoreStates.Running) return;
        Update(record, job =>
        {
            job.Step = null;
            job.FinishedAt = Now;
            if (record.Committed)
            {
                job.State = RestoreStates.Done;
                job.IsChanged = true;
                job.MustSignIn = job.Parts.Any(p => p.Id == BackupPartIds.Postgres);
                foreach (var part in job.Parts) part.State = RestoreStates.Done;
                return;
            }
            job.State = RestoreStates.Failed;
            job.IsChanged = IsRawStuck || _filesStuck;
            job.Problem = job.IsChanged
                ? Stopped + " Turn One stays closed until everything is put back."
                : Stopped + " Everything is as it was.";
            foreach (var part in job.Parts)
                if (part.State is RestoreStates.Running or RestoreStates.Done) part.State = RestoreStates.Undone;
        });
        if (!record.Committed && !record.Job.IsChanged) DiscardSafetyBackup(record);
        _logger.LogWarning("Restore {JobId} was cut by a restart and ended as {State}", record.Job.Id, record.Job.State);
    }

    /// <summary>A new server can start while the one before it still restores, and must not undo that under its feet.</summary>
    private async Task<IAsyncDisposable> WaitForHoldAsync(CancellationToken ct)
    {
        var until = DateTime.UtcNow + _options.HoldLimit;
        var isSaid = false;
        while (true)
        {
            if (await _database.TryHoldAsync(ct) is { } hold) return hold;
            if (!isSaid) _logger.LogWarning("Another server is restoring this database. Waiting until it is done");
            isSaid = true;
            if (DateTime.UtcNow >= until)
                throw new InvalidOperationException("Another server has been restoring this database for too long. Stop it, then start this one again.");
            await Task.Delay(_options.HoldRetry, ct);
        }
    }

    private void RecoverFiles(RestoreRecord? record, LeftBehind left)
    {
        foreach (var id in _uploads.Leftovers())
        {
            bool IsIn(IEnumerable<string> ids) => ids.Any(i => i.StartsWith(id, StringComparison.Ordinal));
            var isRecorded = record != null && id.Length > 0 && IsIn(new[] { record.Job.Id });
            var isFinished = IsIn(left.Finished) || (isRecorded && record!.Committed);
            var isUnfinished = IsIn(left.Unfinished) || (isRecorded && !record!.Committed);
            if (isFinished == isUnfinished)
            {
                // Guessing could put old files over new ones.
                _logger.LogError("The uploads folder holds files of restore {JobId}, and nothing says how it ended. They were left where they are", id);
                continue;
            }
            try
            {
                if (isUnfinished) _uploads.Undo(id);
                _uploads.Remove(id);
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _filesStuck |= isUnfinished;
                _logger.LogError(ex, "Restore {JobId}: the files couldn't be put back", id);
            }
        }
    }

    /// <summary>Puts InfluxDB right after a restore that couldn't, and opens Turn One again.</summary>
    public async Task<bool> RetryRawAsync(CancellationToken ct)
    {
        if (_rawStuck is not { } raw) return true;
        try
        {
            await InfluxSwap.UndoAsync(_buckets, raw.Id, raw.Added, ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning("Restore {JobId}: InfluxDB still can't be switched back. {Error}",
                raw.Id, BackupText.Redact(ex.Message, _backupOptions));
            return false;
        }

        _rawStuck = null;
        var open = !_databaseStuck && !_filesStuck;
        var record = _record;
        if (record != null && Short(record.Job.Id) == raw.Id)
        {
            lock (_lock) record.RawSwitchStarted = false;
            Update(record, job =>
            {
                job.IsChanged = !open;
                if (!open) return;
                job.Problem = (job.Problem?.StartsWith(Stopped, StringComparison.Ordinal) == true
                    ? Stopped
                    : "InfluxDB couldn't be reached during the restore.") + " Everything is as it was now.";
            });
        }
        await Quietly(raw.Id, "the restored InfluxDB copies", () => RemoveNewBucketsAsync(raw.Id, ct));
        if (open) _gate.Open(dataReplaced: false);
        _logger.LogInformation("Restore {JobId}: InfluxDB is as it was", raw.Id);
        return true;
    }

    /// <summary>Removes the InfluxDB buckets a restore left behind. Not while one runs, here or on another server.</summary>
    public async Task CleanUpBucketsAsync(CancellationToken ct)
    {
        if (_backupOptions.InfluxToken.Length == 0 || IsRawStuck) return;
        await using var hold = await _database.TryHoldAsync(ct);
        if (hold == null) return;
        foreach (var id in _finishedAtStart.Concat(_record is { Committed: true } done ? new[] { Short(done.Job.Id) } : Array.Empty<string>()).Distinct())
            await InfluxSwap.RemoveOldAsync(_buckets, id, ct);
        foreach (var bucket in await InfluxSwap.CleanUpAsync(_buckets, ct))
            _logger.LogWarning("InfluxDB bucket {Bucket} was left by a restore. Check it and remove it by hand", bucket);
    }

    // ---- tools ----

    // The dump's own version, or the oldest newer one: a newer one sends settings an older server doesn't know.
    private async Task<string> PickPgRestoreAsync(ArchiveManifest manifest, CancellationToken ct)
    {
        var tool = int.TryParse(manifest.PgDumpVersion?.Split('.')[0], out var major)
            ? await _pgTools.RestoreForAsync(major, ct)
            : await _pgTools.NewestRestoreAsync(ct);
        return tool?.Path
            ?? throw new RestoreRefusedException("The server has no pg_restore new enough for the database dump.");
    }

    private async Task<string> ListDumpAsync(string pgRestore, string dump, CancellationToken ct)
    {
        using var output = new MemoryStream();
        var result = await RunToolAsync(PgRestore.ListCall(pgRestore, dump), output, ct);
        return result.ExitCode == 0
            ? Encoding.UTF8.GetString(output.ToArray())
            : throw ToolFailed("pg_restore couldn't read the database dump", result);
    }

    private async Task RunPgRestoreAsync(string pgRestore, string useList, string dump, CancellationToken ct)
    {
        var call = PgRestore.RestoreCall(pgRestore, _backupOptions.ConnectionString, useList, dump);
        var result = await RunToolAsync(call, null, ct);
        if (!PgRestore.Succeeded(result.ExitCode, result.Error))
            throw new ToolFailedException($"pg_restore failed: {PgRestore.Reason(result.Error)}",
                $"exit code {result.ExitCode}: {PgRestore.WithoutRows(result.Error)}");
    }

    private async Task RestoreBucketAsync(string folder, string bucket, string org, string id, CancellationToken ct)
    {
        var call = new ToolCall(_backupOptions.InfluxPath,
            new[]
            {
                "restore", folder, "--host", _backupOptions.InfluxUrl, "--bucket", bucket, "--org", org,
                "--new-bucket", InfluxSwap.New(bucket, id), "--new-org", _options.InfluxOrg,
            },
            new Dictionary<string, string> { ["INFLUX_TOKEN"] = _backupOptions.InfluxToken });
        var result = await RunToolAsync(call, null, ct);
        if (result.ExitCode != 0) throw ToolFailed("influx restore failed", result);
    }

    private async Task<ToolResult> RunToolAsync(ToolCall call, Stream? output, CancellationToken ct)
    {
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(_backupOptions.PartTimeout);
        try
        {
            return await _tools.RunAsync(call, output, limit.Token);
        }
        catch (ToolMissingException)
        {
            throw new RestoreRefusedException($"{Path.GetFileName(call.FileName)} isn't installed on the server.");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new RestoreRefusedException($"{Path.GetFileName(call.FileName)} took too long and was stopped.");
        }
    }

    private sealed class ToolFailedException : Exception
    {
        public ToolFailedException(string message, string detail) : base(message) => Detail = detail;
        public string Detail { get; }
        public override string ToString() => $"{Message}{Environment.NewLine}{Detail}";
    }

    private ToolFailedException ToolFailed(string what, ToolResult result)
    {
        var reason = BackupText.Short(result.Error, _backupOptions);
        return new ToolFailedException(
            reason.Length == 0 ? $"{what} (code {result.ExitCode})." : $"{what}: {reason}",
            $"exit code {result.ExitCode}: {result.Error}");
    }

    private static void CompareRows(ArchiveManifest manifest, IReadOnlyDictionary<string, long> restored)
    {
        if (manifest.RowsPerTable is not { } expected) return;
        var wrong = expected.Where(t => t.Key.StartsWith("public.", StringComparison.Ordinal))
            .Where(t => !restored.TryGetValue(t.Key, out var rows) || rows != t.Value)
            .Select(t => t.Key).ToList();
        if (wrong.Count > 0)
            throw new RestoreRefusedException(
                $"The restored database doesn't have the rows the backup lists ({string.Join(", ", wrong.Take(3))}).");
    }

    private string Explain(Exception ex) => ex switch
    {
        RestoreRefusedException or ToolFailedException => BackupText.Redact(ex.Message, _backupOptions),
        InvalidDataException => "The backup file is damaged.",
        NpgsqlException or System.Data.Common.DbException => "The database refused: " + BackupText.Short(ex.Message, _backupOptions),
        { InnerException: NpgsqlException inner } => "The database refused: " + BackupText.Short(inner.Message, _backupOptions),
        HttpRequestException or TaskCanceledException => "InfluxDB can't be reached.",
        IOException or UnauthorizedAccessException => "Files couldn't be written or moved. The disk may be full.",
        _ => "The restore failed. The server log says why.",
    };

    // ---- the job ----

    private void Step(RestoreRecord record, string step)
    {
        Update(record, job => job.Step = step);
        _logger.LogInformation("Restore {JobId}: {Step}", record.Job.Id, step);
    }

    private void Part(RestoreRecord record, Progress progress, string part)
    {
        progress.Part = part;
        Update(record, job => job.Parts.First(p => p.Id == part).State = RestoreStates.Running);
    }

    private void Done(RestoreRecord record, string part) =>
        Update(record, job => job.Parts.First(p => p.Id == part).State = RestoreStates.Done);

    private void Update(RestoreRecord record, Action<RestoreJobDto> change)
    {
        lock (_lock)
        {
            change(record.Job);
            try { _store.Save(record); }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                _logger.LogError(ex, "The restore job file couldn't be written");
            }
        }
    }

    private async Task Quietly(string id, string what, Func<Task> remove)
    {
        try { await remove(); }
        catch (Exception ex)
        {
            _logger.LogWarning("Restore {JobId}: {What} couldn't be removed. The next start tries again. {Error}",
                id, what, BackupText.Redact(ex.Message, _backupOptions));
        }
    }

    private void TryDelete(string folder)
    {
        try
        {
            if (Directory.Exists(folder)) Directory.Delete(folder, recursive: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "A restore's working folder couldn't be removed");
        }
    }
}
