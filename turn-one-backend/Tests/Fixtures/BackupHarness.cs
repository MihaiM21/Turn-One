using Application.DTOs;
using Application.Interfaces;
using Infrastructure.Services.Backups;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.Fixtures;

/// <summary>A backup service over a temporary folder, with the outside tools and servers faked.</summary>
public sealed class BackupHarness : IDisposable
{
    public const string DbPassword = "pg-pass-for-tests";
    public const string InfluxToken = "influx-token-for-tests";

    private readonly string _base = Path.Combine(Path.GetTempPath(), "backup-tests-" + Guid.NewGuid().ToString("N"));

    public BackupHarness(int keep = 5, TimeSpan? partTimeout = null)
    {
        Directory.CreateDirectory(Uploads);
        File.WriteAllText(Path.Combine(Uploads, "a.png"), "picture");
        Options = new BackupOptions
        {
            Directory = Path.Combine(_base, "backups"),
            UploadsDirectory = Uploads,
            Keep = keep,
            PartTimeout = partTimeout ?? TimeSpan.FromMinutes(120),
            FreeSpace = _ => FreeBytes,
            ConnectionString = $"Host=db.test;Database=turnone;Username=postgres;Password={DbPassword}",
            InfluxToken = InfluxToken,
        };
        Store = new BackupStore(Options);
        Service = new BackupService(Options, Store, Tools, Postgres, Influx, new FakeVersion(), Time, NullLogger<BackupService>.Instance);
    }

    /// <summary>Null when it can't be told, which is how most tests leave it.</summary>
    public long? FreeBytes { get; set; }
    public string Uploads => Path.Combine(_base, "uploads");
    public string Base => _base;
    public BackupOptions Options { get; }
    public BackupStore Store { get; }
    public BackupService Service { get; }
    public FakeTools Tools { get; } = new();
    public FakePostgres Postgres { get; } = new();
    public FakeInflux Influx { get; } = new();
    public FakeTime Time { get; } = new();

    public async Task<BackupDto> MakeAsync(params string[] parts)
    {
        Time.Now += TimeSpan.FromSeconds(1);
        var started = Service.TryStart(parts.Length == 0 ? BackupPartIds.All.ToList() : parts, "admin")!;
        await Service.RunAsync(started.Id, CancellationToken.None);
        return Service.Find(started.Id)!;
    }

    public string[] FileNames() =>
        Directory.EnumerateFileSystemEntries(Options.Directory).Select(p => Path.GetFileName(p)).Order().ToArray();

    public void Dispose()
    {
        if (Directory.Exists(_base)) Directory.Delete(_base, recursive: true);
    }

    public sealed class FakeTime : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 23, 14, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Now;
    }

    public sealed class FakeTools : IToolRunner
    {
        public List<ToolCall> Calls { get; } = new();
        public string PgDumpVersion { get; set; } = "17.4";
        public string InfluxVersionOutput { get; set; } = "Influx CLI 2.7.5 (git: abc)";
        public int PgDumpExit { get; set; }
        public int InfluxExit { get; set; }
        public string PgDumpError { get; set; } = "";
        public string InfluxError { get; set; } = "";
        public Func<CancellationToken, Task>? DuringDump { get; set; }

        public async Task<ToolResult> RunAsync(ToolCall call, Stream? output, CancellationToken ct)
        {
            lock (Calls) Calls.Add(call);
            if (call.Arguments[0] == "--version") return new ToolResult(0, $"pg_dump (PostgreSQL) {PgDumpVersion}", "");
            if (call.Arguments[0] == "version") return new ToolResult(0, InfluxVersionOutput, "");
            if (call.FileName == "pg_dump")
            {
                await output!.WriteAsync("PGDMP-dump"u8.ToArray(), ct);
                if (DuringDump != null) await DuringDump(ct);
                return new ToolResult(PgDumpExit, "", PgDumpError);
            }
            await File.WriteAllTextAsync(Path.Combine(call.Arguments[1], "backup.manifest"), "influx", ct);
            return new ToolResult(InfluxExit, "", InfluxError);
        }
    }

    public sealed class FakePostgres : IPostgresSource
    {
        public Exception? Fails { get; set; }
        public long Size { get; set; } = 1234;

        public Task<PostgresFacts> GetFactsAsync(CancellationToken ct) =>
            Fails != null ? throw Fails : Task.FromResult(new PostgresFacts("17.2", 17, Size, 2));

        public Task<IPostgresSnapshot> OpenSnapshotAsync(CancellationToken ct) => Task.FromResult<IPostgresSnapshot>(new Snapshot());

        private sealed class Snapshot : IPostgresSnapshot
        {
            public string SnapshotId => "00000003-1";
            public IReadOnlyDictionary<string, long> Rows { get; } = new Dictionary<string, long> { ["public.Users"] = 3 };
            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }

    public sealed class FakeInflux : IInfluxHealth
    {
        public bool Down { get; set; }

        public Task<string> GetVersionAsync(CancellationToken ct) =>
            Down ? throw new HttpRequestException("refused") : Task.FromResult("2.7.11");
    }

    private sealed class FakeVersion : IVersionService
    {
        public Task<global::Domain.Entities.Version> GetCurrentVersionAsync() => Task.FromResult(global::Domain.Entities.Version.Parse("1.2.3"));
        public Task<List<global::Domain.Entities.Version>> GetVersionHistoryAsync() => throw new NotSupportedException();
        public Task<global::Domain.Entities.Version> UpdateVersionAsync(int major, int minor, int patch, string? preRelease = null,
            string? buildMetadata = null, string releaseNotes = "") => throw new NotSupportedException();
    }
}
