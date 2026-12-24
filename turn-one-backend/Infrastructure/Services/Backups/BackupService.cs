using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Channels;
using Application.DTOs;
using Application.Interfaces;
using Infrastructure.Services.Restore;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Infrastructure.Services.Backups;

public enum BackupDeleteResult { Deleted, NotFound, Running }

/// <summary>Makes, lists and removes backups, one at a time.</summary>
public sealed partial class BackupService : IBackupsForRestore
{
    private const string Interrupted = "The server restarted while this was being made.";
    private static readonly TimeSpan ToolCacheTime = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan OverviewTimeout = TimeSpan.FromMilliseconds(600);
    private static readonly TimeSpan RunProbeTimeout = TimeSpan.FromSeconds(15);
    private const string InfluxBackup = "influx backup";
    private static readonly Regex RefusedToken =
        new(@"(?i)unauthorized|forbidden|insufficient permission|not authorized", RegexOptions.Compiled);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    private readonly BackupOptions _options;
    private readonly BackupStore _store;
    private readonly IToolRunner _tools;
    private readonly IPostgresSource _postgres;
    private readonly IInfluxHealth _influx;
    private readonly IPostgresSources _postgresSources;
    private readonly IInfluxSources _influxSources;
    private readonly PostgresTools _pgTools;
    private readonly DumpCheck _dumpCheck;
    private readonly BackupUploads _uploads;
    private readonly IVersionService _version;
    private readonly TimeProvider _time;
    private readonly ILogger<BackupService> _logger;

    private readonly Channel<string> _queue = Channel.CreateUnbounded<string>();
    private readonly Dictionary<string, (DateTimeOffset At, string? Output)> _toolAnswers = new();
    private readonly object _gate = new();
    /// <summary>The backup being made or checked, or the reservation. Only one of them at a time.</summary>
    private string? _running;
    private const string Reserved = "reserved";

    public BackupService(
        BackupOptions options,
        BackupStore store,
        IToolRunner tools,
        IPostgresSource postgres,
        IInfluxHealth influx,
        IPostgresSources postgresSources,
        IInfluxSources influxSources,
        PostgresTools pgTools,
        DumpCheck dumpCheck,
        BackupUploads uploads,
        IVersionService version,
        TimeProvider time,
        ILogger<BackupService> logger)
    {
        _options = options;
        _store = store;
        _tools = tools;
        _postgres = postgres;
        _influx = influx;
        _postgresSources = postgresSources;
        _influxSources = influxSources;
        _pgTools = pgTools;
        _dumpCheck = dumpCheck;
        _uploads = uploads;
        _version = version;
        _time = time;
        _logger = logger;
    }

    /// <summary>Ids waiting to be made by <see cref="RunAsync"/>.</summary>
    public ChannelReader<string> Queue => _queue.Reader;

    private int Keep => Math.Max(1, _options.Keep);
    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    public bool IsBusy
    {
        get { lock (_gate) return _running != null; }
    }

    private Origin Local => new(_options.ConnectionString, _options.InfluxUrl, _options.InfluxToken,
        _postgres, _influx, BackupText.Secrets(_options).ToList(), Detail: null);

    public async Task<BackupOverviewDto> GetOverviewAsync(CancellationToken ct)
    {
        _uploads.Sweep();
        var probes = await Task.WhenAll(BackupPartIds.All.Select(id => ProbeAsync(Local, id, OverviewTimeout, useCache: true, ct)));
        return new BackupOverviewDto
        {
            Sources = probes.Select(p => p.Source).ToList(),
            Backups = _store.List(),
            Keep = Keep,
            FreeBytes = _options.FreeSpace(_store.Root),
        };
    }

    private const long SpareBytes = 1L << 30;

    /// <summary>
    /// A sentence when there clearly isn't room for a backup of these parts, else null. A rough estimate:
    /// InfluxDB is written to a folder and then into the zip, and its size is only known from the last backup.
    /// </summary>
    public async Task<string?> WhyNoRoomAsync(IReadOnlyCollection<string> parts, CancellationToken ct) =>
        IsBusy ? null /* the one being made is using the space; TryStart says so */ : await EstimateRoomAsync(parts, ct);

    private async Task<string?> EstimateRoomAsync(IReadOnlyCollection<string> parts, CancellationToken ct)
    {
        if (_options.FreeSpace(_store.Root) is null) return null;

        long needed = 0;
        if (parts.Contains(BackupPartIds.Influx))
            needed += 2 * (_store.List()
                .Where(b => b.Origin is BackupOrigins.Made or BackupOrigins.BeforeRestore)
                .Select(b => b.Parts.FirstOrDefault(p => p.Id == BackupPartIds.Influx && p.State == BackupStates.Done)?.SizeBytes)
                .FirstOrDefault(size => size != null) ?? 0);
        if (parts.Contains(BackupPartIds.Postgres))
            needed += (await ProbeAsync(Local, BackupPartIds.Postgres, OverviewTimeout, useCache: true, ct)).Source.SizeBytes ?? 0;
        if (parts.Contains(BackupPartIds.Uploads))
            needed += (await ProbeAsync(Local, BackupPartIds.Uploads, OverviewTimeout, useCache: true, ct)).Source.SizeBytes ?? 0;

        return NoRoomFor(needed, "A backup");
    }

    private string? NoRoomFor(long bytes, string what)
    {
        if (_options.FreeSpace(_store.Root) is not { } free) return null;
        var needed = bytes + SpareBytes;
        return free >= needed
            ? null
            : $"{what} needs about {Size(needed, Math.Ceiling)} and the server has {Size(free, Math.Floor)} free.";
    }

    private static string Size(long bytes, Func<double, double> round)
    {
        var (unit, name) = bytes >= 1L << 30 ? (1L << 30, "GB") : (1L << 20, "MB");
        return FormattableString.Invariant($"{round(bytes * 10.0 / unit) / 10:0.#} {name}");
    }

    /// <summary>Queues a backup of the given parts. Null when something else is running.</summary>
    public BackupDto? TryStart(IReadOnlyCollection<string> parts, string createdBy)
    {
        lock (_gate)
        {
            if (_running != null) return null;
            var backup = NewRecord(parts, createdBy, BackupOrigins.Made);
            _running = backup.Id;
            _queue.Writer.TryWrite(backup.Id);
            return backup;
        }
    }

    private BackupDto NewRecord(IReadOnlyCollection<string> parts, string createdBy, string origin, string? originDetail = null)
    {
        _store.EnsureRoot();
        var now = Now;
        var backup = new BackupDto
        {
            Id = BackupStore.NewId(now),
            State = BackupStates.Running,
            CreatedAt = now,
            CreatedBy = createdBy,
            Origin = origin,
            OriginDetail = originDetail,
            Parts = BackupPartIds.All
                .Select(id => new BackupPartDto { Id = id, State = parts.Contains(id) ? BackupStates.Waiting : BackupStates.Skipped })
                .ToList(),
        };
        _store.Save(backup);
        return backup;
    }

    /// <summary>Does the queued work for one backup: makes it, copies it, or checks the file sent for it.</summary>
    public async Task RunAsync(string id, CancellationToken ct)
    {
        var backup = _store.Find(id);
        Origin? origin;
        lock (_gate)
            if (!_copies.Remove(id, out origin)) origin = null;

        try
        {
            if (backup is { State: BackupStates.Checking }) await CheckUploadAsync(backup, ct);
            else if (backup is { State: BackupStates.Running })
            {
                // Without its connection details a copy must not fall back to this server's own.
                if (backup.Origin == BackupOrigins.Copied && origin == null)
                {
                    Fail(backup, Interrupted);
                    _store.Save(backup);
                }
                else await MakeAsync(backup, origin ?? Local, ct);
            }
        }
        finally
        {
            lock (_gate)
                if (_running == id) _running = null;
        }

        PruneQuietly();
    }

    // ---- for restoring ----

    public IDisposable? TryReserve()
    {
        lock (_gate)
        {
            if (_running != null) return null;
            _running = Reserved;
            return new Reservation(this);
        }
    }

    public async Task<BackupDto> MakeSafetyBackupAsync(IReadOnlyCollection<string> parts, string createdBy, CancellationToken ct)
    {
        lock (_gate)
            if (_running != Reserved) throw new InvalidOperationException("The backups have to be reserved first.");

        if (await EstimateRoomAsync(parts, ct) is { } noRoom) throw new InvalidOperationException(noRoom);

        // Not pruned here: that could remove the backup about to be restored. Letting go of the reservation does it.
        var backup = NewRecord(parts, createdBy, BackupOrigins.BeforeRestore);
        await MakeAsync(backup, Local, ct);
        ct.ThrowIfCancellationRequested();

        var made = _store.Find(backup.Id) ?? backup;
        var failed = made.Parts.Where(p => parts.Contains(p.Id) && p.State != BackupStates.Done).ToList();
        if (made.State != BackupStates.Ready || failed.Count > 0)
            throw new InvalidOperationException("What is here now could not be backed up. "
                + (failed.FirstOrDefault(p => p.Problem != null)?.Problem ?? made.Problem));
        return made;
    }

    public void DiscardSafetyBackup(string id)
    {
        if (_store.Find(id) is { Origin: BackupOrigins.BeforeRestore }) _store.Delete(id);
    }

    private sealed class Reservation : IDisposable
    {
        private BackupService? _service;

        public Reservation(BackupService service) => _service = service;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _service, null) is not { } service) return;
            lock (service._gate) service._running = null;
            service.PruneQuietly();
        }
    }

    public BackupDeleteResult Delete(string id)
    {
        lock (_gate)
        {
            var backup = _store.Find(id);
            if (backup == null) return BackupDeleteResult.NotFound;
            if (_running == id || _running == Reserved || backup.State is BackupStates.Running or BackupStates.Checking)
                return BackupDeleteResult.Running;
            _store.Delete(id);
            return BackupDeleteResult.Deleted;
        }
    }

    public BackupDto? Find(string id) => _store.Find(id);

    /// <summary>The finished zip, or null. Deleting the backup while it is being read is allowed.</summary>
    public FileStream? OpenZip(string id)
    {
        if (_store.Find(id) is not { State: BackupStates.Ready }) return null;
        try
        {
            return new FileStream(_store.ZipPath(id), FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete,
                bufferSize: 81920, FileOptions.Asynchronous | FileOptions.SequentialScan);
        }
        catch (FileNotFoundException)
        {
            return null;
        }
    }

    /// <summary>For server start: nothing can still be running then.</summary>
    public void RecoverInterrupted()
    {
        _store.EnsureRoot();
        foreach (var backup in _store.List().Where(b => b.State is BackupStates.Running or BackupStates.Checking))
        {
            _store.RemoveLeftovers(backup.Id);
            File.Delete(_store.ZipPath(backup.Id));
            Fail(backup, Interrupted);
            _store.Save(backup);
            _logger.LogWarning("Backup {BackupId} was interrupted by a restart", backup.Id);
        }
        foreach (var id in _store.IdsWithLeftovers())
            _store.RemoveLeftovers(id);
    }

    // ---- making one ----

    private async Task MakeAsync(BackupDto backup, Origin origin, CancellationToken ct)
    {
        var partial = _store.PartialPath(backup.Id);
        try
        {
            // A copy doesn't know which Turn One its database belongs to.
            if (backup.Origin != BackupOrigins.Copied) backup.TurnOneVersion = await TurnOneVersionAsync();
            var manifest = new Manifest { Id = backup.Id, CreatedAt = backup.CreatedAt, TurnOneVersion = backup.TurnOneVersion };

            await using (var file = new FileStream(partial, FileMode.Create, FileAccess.Write))
            {
                var archive = new BackupArchive(file);
                try
                {
                    foreach (var part in backup.Parts.Where(p => p.State == BackupStates.Waiting))
                    {
                        part.State = BackupStates.Running;
                        _store.Save(backup);
                        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
                        limit.CancelAfter(_options.PartTimeout);
                        try
                        {
                            await WritePartAsync(origin, backup.Id, part, archive, manifest, limit.Token);
                            part.State = BackupStates.Done;
                        }
                        catch (Exception ex) when (ex is not BackupWriteException && !ct.IsCancellationRequested)
                        {
                            part.State = BackupStates.Failed;
                            part.SizeBytes = null;
                            part.Problem = limit.IsCancellationRequested ? TookTooLong(part.Id) : Explain(origin, part.Id, ex);
                            manifest.Missing.Add(new MissingItem(part.Id, part.Problem));
                            _logger.LogError("Backup {BackupId}: {Part} failed. {Error}",
                                backup.Id, part.Id, BackupText.Redact(ex is PartFailedException p ? p.Detail : ex.ToString(), origin.Secrets));

                            // A zip entry can't be taken back. PostgreSQL goes first, so start the file over.
                            if (part.Id == BackupPartIds.Postgres)
                            {
                                archive.Dispose();
                                file.SetLength(0);
                                archive = new BackupArchive(file);
                            }
                        }
                        _store.Save(backup);
                    }

                    if (backup.Parts.Any(p => p.State == BackupStates.Done))
                        await WriteNotesAsync(backup, archive, manifest);
                }
                finally
                {
                    archive.Dispose();
                }
            }

            if (!backup.Parts.Any(p => p.State == BackupStates.Done))
            {
                File.Delete(partial);
                backup.State = BackupStates.Failed;
                backup.Problem = "Nothing could be backed up.";
                backup.FinishedAt = Now;
            }
            else
            {
                await using (var zip = new FileStream(partial, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true))
                {
                    backup.SizeBytes = zip.Length;
                    backup.Sha256 = Convert.ToHexString(await SHA256.HashDataAsync(zip, ct)).ToLowerInvariant();
                }
                File.Move(partial, _store.ZipPath(backup.Id));

                if (backup.Origin == BackupOrigins.Copied) backup.Restore = await CheckCopyAsync(backup, ct);

                var missing = backup.Parts.Where(p => p.State == BackupStates.Failed).Select(p => p.Id).ToList();
                backup.State = BackupStates.Ready;
                backup.IsComplete = missing.Count == 0;
                backup.Problem = backup.IsComplete ? null : $"Not everything is inside. Missing: {string.Join(", ", missing)}.";
                backup.FinishedAt = Now;
            }
            _store.Save(backup);
            _logger.LogInformation("Backup {BackupId} finished: {State}, complete {IsComplete}, {SizeBytes} bytes",
                backup.Id, backup.State, backup.IsComplete, backup.SizeBytes);
        }
        catch (Exception ex)
        {
            var reason = ct.IsCancellationRequested ? "The server stopped while this was being made."
                : ex is BackupWriteException ? "The backup file could not be written. The disk may be full."
                : "The backup could not be made. The server log says why.";
            _logger.LogError("Backup {BackupId} failed. {Error}", backup.Id, BackupText.Redact(ex.ToString(), origin.Secrets));
            try
            {
                _store.RemoveLeftovers(backup.Id);
                File.Delete(_store.ZipPath(backup.Id));
                Fail(backup, reason);
                _store.Save(backup);
            }
            catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException)
            {
                _logger.LogError(cleanup, "Backup {BackupId} could not be cleaned up", backup.Id);
            }
        }
    }

    private void Fail(BackupDto backup, string reason)
    {
        backup.State = BackupStates.Failed;
        backup.IsComplete = false;
        backup.SizeBytes = 0;
        backup.Sha256 = null;
        backup.Problem = reason;
        backup.FinishedAt = Now;
        foreach (var part in backup.Parts.Where(p => p.State != BackupStates.Skipped && p.State != BackupStates.Failed))
        {
            part.State = BackupStates.Failed;
            part.SizeBytes = null;
            part.Problem = reason;
        }
    }

    private async Task WritePartAsync(Origin origin, string id, BackupPartDto part, BackupArchive archive, Manifest manifest, CancellationToken ct)
    {
        var probe = await ProbeAsync(origin, part.Id, RunProbeTimeout, useCache: false, ct);
        if (!probe.Source.IsAvailable) throw new PartFailedException(probe.Source.Problem!, probe.Detail ?? probe.Source.Problem!);

        switch (part.Id)
        {
            case BackupPartIds.Postgres:
                await WritePostgresAsync(origin, part, probe, archive, manifest, ct);
                break;
            case BackupPartIds.Influx:
                await WriteInfluxAsync(origin, id, part, probe, archive, manifest, ct);
                break;
            default:
                await WriteUploadsAsync(part, archive, manifest, ct);
                break;
        }
    }

    private async Task WritePostgresAsync(Origin origin, BackupPartDto part, Probe probe, BackupArchive archive, Manifest manifest, CancellationToken ct)
    {
        await using var snapshot = await origin.Postgres.OpenSnapshotAsync(ct);
        var connection = new NpgsqlConnectionStringBuilder(origin.ConnectionString);

        var arguments = new List<string>
        {
            "--format=custom", "--no-owner", "--no-privileges", "--no-password",
            // Old data a restore hasn't removed yet is no part of Turn One.
            $"--exclude-schema={NpgsqlRestoreDatabase.SchemaPrefix}*", $"--exclude-schema={NpgsqlRestoreDatabase.FinishedPrefix}*",
            $"--snapshot={snapshot.SnapshotId}",
            $"--host={connection.Host}",
            $"--port={connection.Port}",
            $"--dbname={connection.Database}",
        };
        if (!string.IsNullOrEmpty(connection.Username)) arguments.Add($"--username={connection.Username}");

        var environment = new Dictionary<string, string>
        {
            ["PGSSLMODE"] = connection.SslMode switch
            {
                SslMode.Disable => "disable",
                SslMode.Allow => "allow",
                SslMode.Require => "require",
                SslMode.VerifyCA => "verify-ca",
                SslMode.VerifyFull => "verify-full",
                _ => "prefer",
            },
            ["PGCONNECT_TIMEOUT"] = "15",
        };
        if (!string.IsNullOrEmpty(connection.Password)) environment["PGPASSWORD"] = connection.Password;
        if (!string.IsNullOrEmpty(connection.RootCertificate)) environment["PGSSLROOTCERT"] = connection.RootCertificate;

        part.SizeBytes = await archive.AddAsync("postgres.dump", async target =>
        {
            var result = await _tools.RunAsync(new ToolCall(probe.ToolPath!, arguments, environment), target, ct);
            if (result.ExitCode != 0) throw ToolFailed("pg_dump", result, origin);
        });

        manifest.Postgres = new PostgresManifest(probe.ServerVersion, probe.ToolVersion, snapshot.Rows);
    }

    private async Task WriteInfluxAsync(Origin origin, string id, BackupPartDto part, Probe probe, BackupArchive archive, Manifest manifest, CancellationToken ct)
    {
        var temp = _store.TempPath(id);
        try
        {
            Directory.CreateDirectory(temp);
            var call = new ToolCall(_options.InfluxPath,
                new[] { "backup", temp, "--host", origin.InfluxUrl },
                new Dictionary<string, string> { ["INFLUX_TOKEN"] = origin.InfluxToken });
            var result = await _tools.RunAsync(call, null, ct);
            if (result.ExitCode != 0) throw ToolFailed(InfluxBackup, result, origin);

            var (files, _, unreadable) = BackupFiles.Walk(temp);
            if (files.Count == 0 || unreadable.Count > 0)
                throw new PartFailedException("influx backup didn't leave a readable backup.", result.Error);

            long size = 0;
            foreach (var item in files)
            {
                await using var source = item.OpenRead();
                size += await archive.AddAsync("influx/" + BackupFiles.Relative(temp, item.FullName),
                    target => source.CopyToAsync(target, ct), item.LastWriteTime);
            }
            part.SizeBytes = size;
            manifest.Influx = new InfluxManifest(probe.ServerVersion, probe.ToolVersion);
        }
        finally
        {
            if (Directory.Exists(temp)) Directory.Delete(temp, recursive: true);
        }
    }

    private async Task WriteUploadsAsync(BackupPartDto part, BackupArchive archive, Manifest manifest, CancellationToken ct)
    {
        var root = Path.GetFullPath(_options.UploadsDirectory);
        var (files, links, unreadable) = BackupFiles.Walk(root);
        if (!Directory.Exists(root)) manifest.Missing.Add(new MissingItem("uploads", "The uploads folder doesn't exist on this server."));

        long size = 0;
        foreach (var item in files)
        {
            var name = BackupFiles.Relative(root, item.FullName);
            FileStream source;
            try
            {
                source = new FileStream(item.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            }
            catch (Exception ex) when (ex is FileNotFoundException or DirectoryNotFoundException)
            {
                manifest.Missing.Add(new MissingItem("uploads/" + name, "Deleted while the backup was being made."));
                continue;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                unreadable.Add(name);
                continue;
            }

            await using (source)
                size += await archive.AddAsync("uploads/" + name, target => source.CopyToAsync(target, ct), item.LastWriteTime);
        }

        foreach (var link in links) manifest.Missing.Add(new MissingItem("uploads/" + link, "A link, which is not followed."));
        foreach (var name in unreadable) manifest.Missing.Add(new MissingItem("uploads/" + name, "Could not be read."));

        if (unreadable.Count > 0)
            throw new PartFailedException($"{unreadable.Count} uploaded file(s) or folder(s) couldn't be read.",
                "Unreadable: " + string.Join(", ", unreadable));

        part.SizeBytes = size;
        if (links.Count > 0) part.Problem = $"{links.Count} link(s) in the uploads folder were not followed.";
    }

    private async Task WriteNotesAsync(BackupDto backup, BackupArchive archive, Manifest manifest)
    {
        var restore = Encoding.UTF8.GetBytes(RestoreInstructions.Write(backup, manifest.Postgres?.PgDumpVersion));
        await archive.AddAsync("RESTORE.txt", target => target.WriteAsync(restore).AsTask(), Now);

        manifest.Parts = backup.Parts;
        manifest.Files = archive.Files.ToList();
        var json = JsonSerializer.SerializeToUtf8Bytes(manifest, Json);
        await archive.AddAsync("manifest.json", target => target.WriteAsync(json).AsTask(), Now);
    }

    private void PruneQuietly()
    {
        try { Prune(); }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            _logger.LogWarning(ex, "Old backups could not be removed");
        }
    }

    private const int KeptFromElsewhere = 3;
    private const int KeptBeforeRestore = 2;

    /// <summary>Each kind has its own number, so what is brought in never pushes out what was made here.</summary>
    private void Prune()
    {
        lock (_gate)
        {
            // Whoever holds the reservation may be about to read any of them.
            if (_running == Reserved) return;
            var finished = _store.List().Where(b => b.State is BackupStates.Ready or BackupStates.Failed).ToList();
            var made = finished.Where(b => b.Origin == BackupOrigins.Made).ToList();
            var broughtIn = finished.Where(b => b.Origin is BackupOrigins.Uploaded or BackupOrigins.Copied).ToList();
            var safety = finished.Where(b => b.Origin == BackupOrigins.BeforeRestore).ToList();

            var ready = made.Where(b => b.State == BackupStates.Ready).ToList();
            var kept = ready.Take(Keep).ToList();
            // The newest complete one stays, preferably one that holds every part, however many
            // incomplete ones came after it. The one just made is never the one to make room.
            var complete = ready.FirstOrDefault(b => b.IsComplete && b.Parts.All(p => p.State == BackupStates.Done))
                ?? ready.FirstOrDefault(b => b.IsComplete);
            if (complete != null && !kept.Contains(complete))
            {
                if (kept.Count > 1) kept.RemoveAt(kept.Count - 1);
                kept.Add(complete);
            }

            // Failures are counted apart, so a run of them never pushes a good backup out.
            var old = ready.Except(kept)
                .Concat(made.Where(b => b.State == BackupStates.Failed).Skip(Keep))
                .Concat(Beyond(broughtIn, KeptFromElsewhere))
                .Concat(Beyond(safety, KeptBeforeRestore));
            foreach (var backup in old.ToList())
            {
                _store.Delete(backup.Id);
                _logger.LogInformation("Backup {BackupId} removed to make room for newer ones", backup.Id);
            }
        }

        static IEnumerable<BackupDto> Beyond(List<BackupDto> group, int keep) =>
            group.Where(b => b.State == BackupStates.Ready).Skip(keep)
                .Concat(group.Where(b => b.State == BackupStates.Failed).Skip(keep));
    }

    // ---- what can be backed up ----

    private sealed record Probe(BackupSourceDto Source, string? ServerVersion = null, string? ToolVersion = null, string? Detail = null)
    {
        public string? ToolPath { get; init; }
    }

    private async Task<Probe> ProbeAsync(Origin origin, string id, TimeSpan timeout, bool useCache, CancellationToken ct)
    {
        try
        {
            return id switch
            {
                BackupPartIds.Postgres => await ProbePostgresAsync(origin, timeout, useCache, ct),
                BackupPartIds.Influx => await ProbeInfluxAsync(origin, timeout, useCache, ct),
                _ => ProbeUploads(),
            };
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            var problem = id switch
            {
                BackupPartIds.Postgres => "The database can't be reached.",
                BackupPartIds.Influx => "InfluxDB can't be reached.",
                _ => "The uploads folder can't be read.",
            };
            return Unavailable(id, problem, detail: ex.ToString());
        }
    }

    // Started right before the network call, so a slow tool start doesn't eat into it.
    private static CancellationTokenSource Limit(TimeSpan timeout, CancellationToken ct)
    {
        var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(timeout);
        return limit;
    }

    private static Probe Unavailable(string id, string problem, string? serverDetail = null, long? size = null, string? detail = null) =>
        new(new BackupSourceDto { Id = id, IsAvailable = false, Problem = problem, SizeBytes = size, Detail = serverDetail }, Detail: detail);

    private async Task<Probe> ProbePostgresAsync(Origin origin, TimeSpan timeout, bool useCache, CancellationToken ct)
    {
        const string id = BackupPartIds.Postgres;
        var tools = await _pgTools.DumpsAsync(useCache, ct);
        using var limit = Limit(timeout, ct);
        var facts = await origin.Postgres.GetFactsAsync(limit.Token);
        var detail = $"{facts.Tables} tables, PostgreSQL {facts.ServerVersion}";

        if (tools.For(facts.ServerMajor) is not { } tool)
            return Unavailable(id, WhyNoDumpTool(tools, facts.ServerMajor), detail, facts.SizeBytes);

        return new Probe(new BackupSourceDto { Id = id, IsAvailable = true, SizeBytes = facts.SizeBytes, Detail = detail },
            facts.ServerVersion, tool.Version) { ToolPath = tool.Path };
    }

    private static string WhyNoDumpTool(DumpTools tools, int serverMajor) =>
        tools.Found.Count > 0
            ? $"pg_dump {tools.Found.Max(t => t.Major)} on the server is older than PostgreSQL {serverMajor}, so it can't dump it."
            : tools.Unreadable
                ? "The version of pg_dump on the server can't be read."
                : "pg_dump isn't installed on the server.";

    private async Task<Probe> ProbeInfluxAsync(Origin origin, TimeSpan timeout, bool useCache, CancellationToken ct)
    {
        const string id = BackupPartIds.Influx;
        var answer = await AskToolAsync(_options.InfluxPath, "version", useCache, ct);
        if (answer == null) return Unavailable(id, "The influx tool isn't installed on the server.");
        if (string.IsNullOrWhiteSpace(origin.InfluxToken)) return Unavailable(id, "No InfluxDB token is configured on the server.");

        using var limit = Limit(timeout, ct);
        var version = await origin.Influx.GetVersionAsync(limit.Token);
        // "Influx CLI 2.7.5 (git: ...)", or "Influx CLI dev (...)" from the official image.
        var cli = Regex.Match(answer, @"CLI\s+v?(\S+)");
        return new Probe(new BackupSourceDto { Id = id, IsAvailable = true, Detail = $"InfluxDB {version}".TrimEnd() },
            version, cli.Success ? cli.Groups[1].Value : null);
    }

    private Probe ProbeUploads()
    {
        var (files, _, unreadable) = BackupFiles.Walk(Path.GetFullPath(_options.UploadsDirectory));
        var size = files.Sum(f => f.Length);
        var detail = files.Count == 1 ? "1 file" : $"{files.Count} files";
        return unreadable.Count > 0
            ? Unavailable(BackupPartIds.Uploads, "Part of the uploads folder can't be read.", detail, size)
            : new Probe(new BackupSourceDto { Id = BackupPartIds.Uploads, IsAvailable = true, SizeBytes = size, Detail = detail });
    }

    /// <summary>What the tool says about its version, or null when it can't be started or fails.</summary>
    private async Task<string?> AskToolAsync(string path, string argument, bool useCache, CancellationToken ct)
    {
        lock (_toolAnswers)
            if (useCache && _toolAnswers.TryGetValue(path, out var cached) && _time.GetUtcNow() - cached.At < ToolCacheTime)
                return cached.Output;

        string? output = null;
        try
        {
            // Longer than the overview's limit: a slow first start would be cached as "not installed".
            using var limit = new CancellationTokenSource(RunProbeTimeout);
            var result = await _tools.RunAsync(new ToolCall(path, new[] { argument }, new Dictionary<string, string>()), null, limit.Token);
            if (result.ExitCode == 0) output = result.Output;
        }
        catch (Exception ex) when (ex is ToolMissingException or OperationCanceledException) { }

        ct.ThrowIfCancellationRequested();
        lock (_toolAnswers) _toolAnswers[path] = (_time.GetUtcNow(), output);
        return output;
    }

    private async Task<string?> TurnOneVersionAsync()
    {
        try { return (await _version.GetCurrentVersionAsync()).VersionString; }
        catch (Exception ex) when (ex is IOException or FormatException or ArgumentException) { return null; }
    }

    // ---- words ----

    private sealed class PartFailedException : Exception
    {
        public PartFailedException(string message, string detail) : base(message) => Detail = detail;
        public string Detail { get; }
    }

    private PartFailedException ToolFailed(string name, ToolResult result, Origin origin)
    {
        var reason = BackupText.Short(result.Error, origin.Secrets);
        var problem = reason.Length == 0 ? $"{name} failed with code {result.ExitCode}." : $"{name} failed: {reason}";
        if (name == InfluxBackup && RefusedToken.IsMatch(result.Error))
            problem = "The InfluxDB token may not read everything: a backup needs the operator token.";
        return new PartFailedException(
            problem,
            $"{name} exit code {result.ExitCode}: {result.Error}");
    }

    private string TookTooLong(string part) => FormattableString.Invariant(
        $"Backing up {part} took longer than {_options.PartTimeout.TotalMinutes:0.##} minutes and was stopped.");

    private static string Explain(Origin origin, string part, Exception ex) => ex switch
    {
        PartFailedException => BackupText.Redact(ex.Message, origin.Secrets),
        NpgsqlException => "The database can't be reached: " + BackupText.Short(ex.Message, origin.Secrets),
        _ => $"Backing up {part} failed. The server log says why.",
    };

    private sealed class Manifest
    {
        public string Id { get; set; } = "";
        public DateTime CreatedAt { get; set; }
        public string? TurnOneVersion { get; set; }
        public List<BackupPartDto> Parts { get; set; } = new();
        public PostgresManifest? Postgres { get; set; }
        public InfluxManifest? Influx { get; set; }
        public List<BackupFileEntry> Files { get; set; } = new();
        public List<MissingItem> Missing { get; set; } = new();
    }

    private sealed record PostgresManifest(string? ServerVersion, string? PgDumpVersion, IReadOnlyDictionary<string, long> RowsPerTable);
    private sealed record InfluxManifest(string? ServerVersion, string? CliVersion);
    private sealed record MissingItem(string What, string Why);
}
