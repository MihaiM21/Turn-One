using System.IO.Compression;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Application.DTOs;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Infrastructure.Services.Backups;

public enum FinishUploadResult { Started, Unknown, MissingBytes, Busy }

/// <summary>A copy that was checked and can start. Holds the other server's credentials, in memory only.</summary>
public sealed class CopyPlan
{
    internal CopyPlan(BackupService.Origin origin) => Origin = origin;
    internal BackupService.Origin Origin { get; }
}

/// <summary>Bringing backups in: a file that was sent, or another database.</summary>
public sealed partial class BackupService
{
    private static readonly TimeSpan CopyConnectTimeout = TimeSpan.FromSeconds(10);
    private static readonly Regex HostName = new(@"\A[A-Za-z0-9._:\-\[\]]{1,255}\z", RegexOptions.Compiled);

    private readonly Dictionary<string, Origin> _copies = new();

    /// <summary>Where the databases of one backup are, and what must not be repeated about them.</summary>
    internal sealed record Origin(
        string ConnectionString, string InfluxUrl, string InfluxToken,
        IPostgresSource Postgres, IInfluxHealth Influx, IReadOnlyList<string> Secrets, string? Detail);

    // ---- uploading ----

    /// <summary>A sentence when a file of this size can't be taken now.</summary>
    public string? WhyNoUpload(long sizeBytes)
    {
        if (IsBusy) return "Something else is running. Try again when it has finished.";
        _store.EnsureRoot();
        return NoRoomFor(sizeBytes, "This file");
    }

    public (FinishUploadResult Result, BackupDto? Backup) FinishUpload(string id, string createdBy)
    {
        lock (_gate)
        {
            if (_running != null) return (FinishUploadResult.Busy, null);
            if (_uploads.TakeFinished(id, out var missing) is not { } upload)
                return (missing ? FinishUploadResult.MissingBytes : FinishUploadResult.Unknown, null);

            File.Move(_store.UploadPath(id), _store.ZipPath(id));
            var backup = new BackupDto
            {
                Id = id,
                State = BackupStates.Checking,
                Origin = BackupOrigins.Uploaded,
                OriginDetail = upload.FileName,
                CreatedAt = Now,
                CreatedBy = createdBy,
                SizeBytes = new FileInfo(_store.ZipPath(id)).Length,
                Parts = BackupPartIds.All.Select(p => new BackupPartDto { Id = p }).ToList(),
            };
            _store.Save(backup);
            _running = id;
            _queue.Writer.TryWrite(id);
            return (FinishUploadResult.Started, backup);
        }
    }

    private async Task CheckUploadAsync(BackupDto backup, CancellationToken ct)
    {
        var path = _store.ZipPath(backup.Id);
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limit.CancelAfter(_options.PartTimeout);
        try
        {
            // The file already takes its own size on the disk, so that much may be inside it on top of what is free:
            // only something that unpacks to far more than it looks is refused.
            var room = _options.FreeSpace(_store.Root) + new FileInfo(path).Length;
            var archive = await UploadedArchiveCheck.ReadAsync(path, room, limit.Token);
            var restore = new BackupRestoreDto { IsPossible = true };
            if (archive.HasDump)
            {
                var verdict = await CheckDumpAsync(path, limit.Token);
                if (!verdict.IsUsable) throw new UploadRefusedException(verdict.Problem!);
                restore = new BackupRestoreDto { IsPossible = verdict.Problem == null, Problem = verdict.Problem };
            }

            await using (var zip = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true))
                backup.Sha256 = Convert.ToHexString(await SHA256.HashDataAsync(zip, limit.Token)).ToLowerInvariant();
            backup.Parts = archive.Parts;
            backup.IsComplete = archive.IsComplete;
            backup.TurnOneVersion = archive.TurnOneVersion;
            // The file's own claim: taken only when it could be true.
            backup.DataFrom = archive.CreatedAt is { Year: >= 2000 } made && made.UtcDateTime <= Now.AddDays(1)
                ? made.UtcDateTime
                : null;
            backup.Restore = restore;
            backup.State = BackupStates.Ready;
            backup.FinishedAt = Now;
            _logger.LogInformation("Backup {BackupId}: the uploaded file is in order", backup.Id);
        }
        catch (Exception ex)
        {
            var reason = ex is UploadRefusedException ? ex.Message
                : ct.IsCancellationRequested ? "The server stopped while this was being checked."
                : limit.IsCancellationRequested ? "Checking it took too long and was stopped."
                : "The file could not be checked. The server log says why.";
            if (ex is UploadRefusedException) _logger.LogWarning("Backup {BackupId}: the uploaded file was refused. {Reason}", backup.Id, reason);
            else _logger.LogError(ex, "Backup {BackupId}: checking the uploaded file failed", backup.Id);

            File.Delete(path);
            foreach (var part in backup.Parts) part.State = BackupStates.Skipped;
            Fail(backup, reason);
        }
        _store.Save(backup);
    }

    private Task<DumpVerdict> CheckDumpAsync(string zipPath, CancellationToken ct) => _dumpCheck.CheckAsync(() =>
    {
        var zip = ZipFile.OpenRead(zipPath);
        return new OwnedStream(zip.GetEntry("postgres.dump")!.Open(), zip);
    }, ct);

    private async Task<BackupRestoreDto> CheckCopyAsync(BackupDto backup, CancellationToken ct)
    {
        if (backup.Parts.All(p => p.Id != BackupPartIds.Postgres || p.State != BackupStates.Done))
            return new BackupRestoreDto { IsPossible = true }; // only raw data: nothing in it can be newer than this build

        var verdict = await CheckDumpAsync(_store.ZipPath(backup.Id), ct);
        return new BackupRestoreDto { IsPossible = verdict.Problem == null, Problem = verdict.Problem };
    }

    // ---- copying ----

    /// <summary>A sentence when the fields can't be used at all, before anything is contacted.</summary>
    public static string? WhyNotCopyFields(CopyBackupRequest request)
    {
        var db = request.Postgres;
        if (db == null || string.IsNullOrWhiteSpace(db.Host) || string.IsNullOrWhiteSpace(db.Database)
            || string.IsNullOrWhiteSpace(db.Username) || db.Password == null)
            return "Fill in the host, database, user name and password of the other database.";
        if (!HostName.IsMatch(db.Host.Trim())) return "That host name isn't valid.";
        if (db.Port is < 1 or > 65535) return "The port is a number from 1 to 65535.";
        // pg_dump reads a database name with "=" or "://" in it as a whole connection string.
        if (new[] { db.Database, db.Username }.Any(v => v.Contains('=') || v.Contains("://")))
            return "The database and user names can't contain \"=\" or \"://\".";
        if (db.Ssl is not (null or "prefer" or "require" or "disable")) return "SSL is prefer, require or disable.";

        if (request.Influx is { } influx)
        {
            if (!Uri.TryCreate(influx.Url, UriKind.Absolute, out var url) || url.Scheme is not ("http" or "https") || url.UserInfo.Length > 0)
                return "The InfluxDB address starts with http:// or https://.";
            if (string.IsNullOrWhiteSpace(influx.Token)) return "Give the token of the other InfluxDB.";
        }
        return null;
    }

    /// <summary>Connects and looks before anything is queued. A refusal says why; a plan is ready to start.</summary>
    public async Task<(CopyPlan? Plan, string? Refused, string? NoRoom)> PrepareCopyAsync(CopyBackupRequest request, CancellationToken ct)
    {
        if (WhyNotCopyFields(request) is { } invalid) return (null, invalid, null);

        var db = request.Postgres!;
        var connection = new NpgsqlConnectionStringBuilder
        {
            Host = db.Host!.Trim(),
            Port = db.Port ?? 5432,
            Database = db.Database,
            Username = db.Username,
            Password = db.Password,
            SslMode = db.Ssl switch { "require" => SslMode.Require, "disable" => SslMode.Disable, _ => SslMode.Prefer },
            Timeout = (int)CopyConnectTimeout.TotalSeconds,
            Pooling = false,
        }.ConnectionString;
        var url = request.Influx?.Url?.TrimEnd('/') ?? "";
        var token = request.Influx?.Token ?? "";
        var secrets = new[] { db.Password!, db.Username!, token };

        ForeignDatabase found;
        using (var limit = Limit(CopyConnectTimeout, ct))
        {
            try
            {
                found = await _postgresSources.InspectAsync(connection, _options.ConnectionString, limit.Token);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                var reason = limit.IsCancellationRequested ? "It didn't answer in time."
                    // No answer from a server at all; what the system says about that means little to a person.
                    : ex is SocketException || ex is NpgsqlException { InnerException: SocketException or TimeoutException }
                        ? "No database server answers at that host and port."
                        : ex is PostgresException refused ? WhyRefused(refused, secrets)
                        : BackupText.Short(ex.Message, secrets);
                _logger.LogWarning("The other database could not be reached. {Reason}", reason);
                return (null, "The other database can't be reached: " + reason, null);
            }
        }

        if (!found.IsTurnOne) return (null, "That isn't a Turn One database.", null);
        if (found.IsOwn) return (null, "That is the database this server uses. Make a backup instead.", null);
        var tools = await _pgTools.DumpsAsync(useCache: false, ct);
        if (tools.For(found.Facts.ServerMajor) == null) return (null, WhyNoDumpTool(tools, found.Facts.ServerMajor), null);

        var influxHealth = request.Influx == null ? _influx : _influxSources.For(url);
        if (request.Influx != null)
        {
            using var limit = Limit(CopyConnectTimeout, ct);
            try
            {
                await influxHealth.GetVersionAsync(limit.Token);
            }
            catch (Exception ex) when (!ct.IsCancellationRequested)
            {
                _logger.LogWarning("The other InfluxDB could not be reached. {Reason}", BackupText.Short(ex.Message, secrets));
                return (null, "The other InfluxDB can't be reached.", null);
            }
        }

        _store.EnsureRoot();
        if (NoRoomFor(found.Facts.SizeBytes, "A copy") is { } noRoom) return (null, null, noRoom);

        var origin = new Origin(connection, url, token, _postgresSources.For(connection), influxHealth, secrets,
            $"{db.Database} on {db.Host!.Trim()}");
        return (new CopyPlan(origin), null, null);
    }

    public static string WhyRefused(PostgresException refused, IReadOnlyList<string> secrets) => refused.SqlState switch
    {
        PostgresErrorCodes.InvalidPassword or PostgresErrorCodes.InvalidAuthorizationSpecification => "The user name or password isn't right, or that user may not connect from here.",
        PostgresErrorCodes.InvalidCatalogName => "There is no database with that name on it.",
        PostgresErrorCodes.InsufficientPrivilege => "That user isn't allowed to read it.",
        _ => BackupText.Short(refused.MessageText, secrets),
    };

    /// <summary>Null when something else is running.</summary>
    public BackupDto? TryStartCopy(CopyPlan plan, string createdBy)
    {
        lock (_gate)
        {
            if (_running != null) return null;
            var parts = plan.Origin.InfluxUrl.Length > 0
                ? new[] { BackupPartIds.Postgres, BackupPartIds.Influx }
                : new[] { BackupPartIds.Postgres };
            var backup = NewRecord(parts, createdBy, BackupOrigins.Copied, plan.Origin.Detail);
            _copies[backup.Id] = plan.Origin;
            _running = backup.Id;
            _queue.Writer.TryWrite(backup.Id);
            return backup;
        }
    }

    /// <summary>A zip entry that closes its archive with it.</summary>
    private sealed class OwnedStream : Stream
    {
        private readonly Stream _inner;
        private readonly IDisposable _owner;

        public OwnedStream(Stream inner, IDisposable owner)
        {
            _inner = inner;
            _owner = owner;
        }

        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override int Read(byte[] buffer, int offset, int count) => _inner.Read(buffer, offset, count);
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken ct = default) => _inner.ReadAsync(buffer, ct);
        public override void Flush() { }
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _inner.Dispose();
                _owner.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
