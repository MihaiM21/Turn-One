using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Infrastructure.Services.Backups;
using Infrastructure.Services.Restore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.Fixtures;

/// <summary>
/// A restore service over temporary folders, with PostgreSQL, InfluxDB, the tools and the server faked.
/// The backup holds one table with 3 rows, buckets "telemetry" and "extra", and one picture.
/// </summary>
public sealed class RestoreHarness : IDisposable
{
    public const string BackupId = "20261223-140000-abcd";
    private readonly string _base = Path.Combine(Path.GetTempPath(), "restore-tests-" + Guid.NewGuid().ToString("N"));

    public RestoreHarness()
    {
        Directory.CreateDirectory(Uploads);
        Directory.CreateDirectory(Backups);
        File.WriteAllText(Path.Combine(Uploads, "old.png"), "old picture");
        Options = new BackupOptions
        {
            Directory = Backups,
            UploadsDirectory = Uploads,
            FreeSpace = _ => FreeBytes,
            ConnectionString = "Host=db.test;Database=turnone;Username=postgres;Password=pg-pass-for-tests",
            InfluxToken = "influx-token-for-tests",
        };
        RestoreOptions = new RestoreOptions
        {
            InfluxOrg = "TurnOne",
            RequestGrace = TimeSpan.FromMilliseconds(100),
            WorkLimit = TimeSpan.FromMilliseconds(300),
            HoldRetry = TimeSpan.FromMilliseconds(5),
            HoldLimit = TimeSpan.FromMilliseconds(200),
        };
        Source = new FakeBackups(this);
        Tools = new FakeTools(this);
        WriteZip();
        Service = NewService();
    }

    public string Backups => Path.Combine(_base, "backups");
    public string Uploads => Path.Combine(_base, "uploads");
    public string ZipPath => Path.Combine(Backups, BackupId + ".zip");

    public BackupOptions Options { get; }
    public RestoreOptions RestoreOptions { get; }
    public RestoreService Service { get; private set; }
    public RestoreStore Store { get; private set; } = null!;
    public MaintenanceGate Gate { get; private set; } = null!;
    public FakeDatabase Database { get; } = new();
    public FakeBuckets Buckets { get; } = new();
    public FakeHost Host { get; } = new();
    public FakeBackups Source { get; }
    public FakeTools Tools { get; }
    public string? NotPossible { get; set; }
    public long? FreeBytes { get; set; }

    /// <summary>A service as a server that has just started would make it: same files, a new gate.</summary>
    public RestoreService NewService()
    {
        Gate = new MaintenanceGate();
        Store = new RestoreStore(Backups);
        var pgTools = new PostgresTools(Options, Tools, TimeProvider.System);
        return Service = new RestoreService(Options, RestoreOptions, Source, Database, Buckets, Tools, pgTools,
            new DumpCheck(pgTools, Tools), Host, Gate, Store,
            TimeProvider.System, NullLogger<RestoreService>.Instance);
    }

    public RestoreStart Start(bool safetyBackup = false, params string[] parts) =>
        Service.Start(BackupId, parts.Length == 0 ? BackupPartIds.All.ToList() : parts, safetyBackup, Host.Admin.Id, "admin");

    public async Task<RestoreJobDto> RunAsync(bool safetyBackup = false, params string[] parts)
    {
        var started = Start(safetyBackup, parts);
        if (started.Outcome != RestoreStartOutcome.Accepted) throw new InvalidOperationException(started.Problem);
        Service.Queue.TryRead(out var run);
        await Service.RunAsync(run!, CancellationToken.None);
        return Service.Find(started.Job!.Id)!;
    }

    public string[] UploadNames() =>
        Directory.EnumerateFileSystemEntries(Uploads).Select(p => Path.GetFileName(p)).Order().ToArray();

    public void WriteZip(Action<Dictionary<string, byte[]>>? change = null, bool breakHash = false)
    {
        var files = new Dictionary<string, byte[]>
        {
            ["postgres.dump"] = "PGDMP"u8.ToArray(),
            ["influx/20261223T140000Z.manifest"] = Encoding.UTF8.GetBytes(
                """{"buckets":[{"organizationName":"TurnOne","bucketName":"_monitoring"},{"organizationName":"TurnOne","bucketName":"telemetry"},{"organizationName":"Old","bucketName":"extra"}]}"""),
            ["uploads/new.png"] = "new picture"u8.ToArray(),
        };
        change?.Invoke(files);
        var listed = files.Select(f => new
        {
            path = f.Key,
            sizeBytes = f.Value.Length,
            sha256 = Convert.ToHexString(SHA256.HashData(breakHash && f.Key == "postgres.dump" ? "other"u8.ToArray() : f.Value)),
        });
        File.Delete(ZipPath);
        using var zip = ZipFile.Open(ZipPath, ZipArchiveMode.Create);
        foreach (var (name, content) in files)
        {
            using var stream = zip.CreateEntry(name).Open();
            stream.Write(content);
        }
        using var manifest = zip.CreateEntry("manifest.json").Open();
        JsonSerializer.Serialize(manifest, new { files = listed, postgres = new { rowsPerTable = new Dictionary<string, long> { ["public.Users"] = 3 } } });
    }

    public void Dispose()
    {
        while (Service.Queue.TryRead(out var run)) run.Zip.Dispose();
        if (Directory.Exists(_base)) Directory.Delete(_base, recursive: true);
    }

    public sealed class FakeDatabase : IRestoreDatabase
    {
        public Dictionary<string, long> Public { get; set; } = new() { ["public.Users"] = 7, ["public.OnlyNow"] = 1 };
        public Dictionary<string, Dictionary<string, long>> Aside { get; } = new();
        /// <summary>Data of finished restores that is still there.</summary>
        public Dictionary<string, Dictionary<string, long>> Old { get; } = new();
        public Exception? MoveBackFails { get; set; }
        public Exception? DropFails { get; set; }
        /// <summary>The commit goes through but its answer never arrives.</summary>
        public bool CommitAnswerIsLost { get; set; }
        /// <summary>Attempts at the lock that find it taken by another server.</summary>
        public int HeldElsewhere { get; set; }
        /// <summary>What the other server does before it lets go.</summary>
        public Action? BeforeLettingGo { get; set; }
        public bool Held { get; private set; }

        public Task<IReadOnlyDictionary<string, long>> CountRowsAsync(CancellationToken ct) =>
            Task.FromResult<IReadOnlyDictionary<string, long>>(new Dictionary<string, long>(Public));

        public Task MoveAsideAsync(string id, CancellationToken ct)
        {
            Aside[id] = Public;
            Public = new();
            return Task.CompletedTask;
        }

        public Task MoveBackAsync(string id, CancellationToken ct)
        {
            if (MoveBackFails != null) throw MoveBackFails;
            Public = Aside[id];
            Aside.Remove(id);
            return Task.CompletedTask;
        }

        public Task CommitAsync(string id, CancellationToken ct)
        {
            Old[id] = Aside[id];
            Aside.Remove(id);
            return CommitAnswerIsLost ? throw new IOException("connection lost") : Task.CompletedTask;
        }

        public Task DropOldAsync(string id, CancellationToken ct)
        {
            if (DropFails != null) throw DropFails;
            Old.Remove(id);
            return Task.CompletedTask;
        }

        public Task<LeftBehind> FindAsideAsync(CancellationToken ct) =>
            Task.FromResult(new LeftBehind(Aside.Keys.ToList(), Old.Keys.ToList()));

        public Task<IAsyncDisposable?> TryHoldAsync(CancellationToken ct)
        {
            if (HeldElsewhere-- > 0) return Task.FromResult<IAsyncDisposable?>(null);
            if (Held) throw new InvalidOperationException("held twice");
            BeforeLettingGo?.Invoke();
            BeforeLettingGo = null;
            Held = true;
            return Task.FromResult<IAsyncDisposable?>(new Letting(() => Held = false));
        }

        private sealed class Letting : IAsyncDisposable
        {
            private readonly Action _go;
            public Letting(Action go) => _go = go;
            public ValueTask DisposeAsync()
            {
                _go();
                return ValueTask.CompletedTask;
            }
        }
    }

    public sealed class FakeBuckets : IInfluxBuckets
    {
        /// <summary>Name to what is in it.</summary>
        public Dictionary<string, string> Contents { get; } = new() { ["telemetry"] = "current", ["kept"] = "untouched" };
        public bool Down { get; set; }
        /// <summary>Stops answering when this many changes have been made.</summary>
        public int? DiesAfter { get; set; }
        private int _changes;

        public Task<IReadOnlyList<InfluxBucket>> ListAsync(CancellationToken ct)
        {
            Check();
            return Task.FromResult<IReadOnlyList<InfluxBucket>>(Contents.Keys.Select(n => new InfluxBucket(n, n)).ToList());
        }

        // The id of a fake bucket is its name when it was listed.
        public Task RenameAsync(string id, string name, CancellationToken ct)
        {
            Change();
            var key = _ids.GetValueOrDefault(id, id);
            Contents.Add(name, Contents[key]);
            Contents.Remove(key);
            _ids[id] = name;
            return Task.CompletedTask;
        }

        public Task DeleteAsync(string id, CancellationToken ct)
        {
            Change();
            Contents.Remove(_ids.GetValueOrDefault(id, id));
            return Task.CompletedTask;
        }

        private readonly Dictionary<string, string> _ids = new();

        private void Check()
        {
            if (Down) throw new HttpRequestException("refused");
            _ids.Clear();
        }

        private void Change()
        {
            if (DiesAfter is { } limit && _changes >= limit) Down = true;
            if (Down) throw new HttpRequestException("refused");
            _changes++;
        }
    }

    public sealed class FakeHost : IRestoreHost
    {
        public User Admin { get; } = new() { Id = Guid.NewGuid(), Email = "admin@example.com", Username = "admin", Password = "hash" };
        public Exception? UpgradeFails { get; set; }
        public int Upgrades { get; private set; }
        public bool ForgotEverything { get; private set; }

        public Task<User?> FindAdminAsync(Guid id, CancellationToken ct) => Task.FromResult<User?>(Admin);

        public Task UpgradeAsync(User admin, CancellationToken ct)
        {
            Upgrades++;
            return UpgradeFails != null ? throw UpgradeFails : Task.CompletedTask;
        }

        public void Forget(bool dataReplaced) => ForgotEverything |= dataReplaced;
    }

    public sealed class FakeBackups : IBackupsForRestore
    {
        private readonly RestoreHarness _h;
        public FakeBackups(RestoreHarness h) => _h = h;

        public bool Busy { get; set; }
        public bool Reserved { get; private set; }
        public bool SafetyFails { get; set; }
        public bool SafetyThrows { get; set; }
        public List<string>? SafetyParts { get; private set; }
        public List<string> Discarded { get; } = new();
        public string[] Parts { get; set; } = { "postgres", "influx", "uploads" };

        public BackupDto? Find(string id) => id != BackupId ? null : new BackupDto
        {
            Id = id,
            State = BackupStates.Ready,
            Restore = new BackupRestoreDto { IsPossible = _h.NotPossible == null, Problem = _h.NotPossible },
            Parts = Parts.Select(p => new BackupPartDto { Id = p, State = BackupStates.Done }).ToList(),
        };

        public FileStream? OpenZip(string id) => File.OpenRead(_h.ZipPath);

        public void DiscardSafetyBackup(string id) => Discarded.Add(id);

        public IDisposable? TryReserve()
        {
            if (Busy || Reserved) return null;
            Reserved = true;
            return new Release(() => Reserved = false);
        }

        public Task<BackupDto> MakeSafetyBackupAsync(IReadOnlyCollection<string> parts, string createdBy, CancellationToken ct)
        {
            SafetyParts = parts.ToList();
            if (SafetyThrows) throw new InvalidOperationException("No room for it.");
            return Task.FromResult(new BackupDto
            {
                Id = "20261223-140100-beef",
                State = SafetyFails ? BackupStates.Failed : BackupStates.Ready,
                IsComplete = !SafetyFails,
            });
        }

        private sealed class Release : IDisposable
        {
            private readonly Action _release;
            public Release(Action release) => _release = release;
            public void Dispose() => _release();
        }
    }

    public sealed class FakeTools : IToolRunner
    {
        private readonly RestoreHarness _h;
        public FakeTools(RestoreHarness h) => _h = h;

        public List<ToolCall> Calls { get; } = new();
        public string Toc { get; set; } =
            "; header\n1; 1259 1 TABLE public Users postgres\n2; 2615 2200 SCHEMA - public owner\n3; 1259 3 TABLE public __EFMigrationsHistory postgres\n";
        public string Migration { get; set; } = DumpCheck.KnownMigrations.First();
        public int RestoreExit { get; set; }
        public string RestoreError { get; set; } = "";
        public long RestoredRows { get; set; } = 3;
        public int InfluxExit { get; set; }
        public Action? DuringRestore { get; set; }

        public async Task<ToolResult> RunAsync(ToolCall call, Stream? output, CancellationToken ct)
        {
            Calls.Add(call);
            if (call.Arguments[0] == "--version") return new ToolResult(0, "pg_restore (PostgreSQL) 17.4", "");
            if (call.Arguments[0] == "--data-only")
            {
                await output!.WriteAsync(Encoding.UTF8.GetBytes($"COPY public.\"__EFMigrationsHistory\" FROM stdin;\n{Migration}\t9.0.9\n\\.\n"), ct);
                return new ToolResult(0, "", "");
            }
            if (call.Arguments[0] == "--list")
            {
                await output!.WriteAsync(Encoding.UTF8.GetBytes(Toc), ct);
                return new ToolResult(0, "", "");
            }
            if (call.FileName == "pg_restore")
            {
                _h.Database.Public["public.Users"] = RestoredRows;
                DuringRestore?.Invoke();
                return new ToolResult(RestoreExit, "", RestoreError);
            }
            var bucket = call.Arguments[call.Arguments.ToList().IndexOf("--new-bucket") + 1];
            if (InfluxExit == 0) _h.Buckets.Contents[bucket] = "restored";
            return new ToolResult(InfluxExit, "", InfluxExit == 0 ? "" : "Error: restore broke");
        }
    }
}
