using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Application.DTOs;
using FluentAssertions;
using Infrastructure.Services.Backups;
using Tests.Fixtures;

namespace Tests.Infrastructure;

public class BackupIncomingTests
{
    private static readonly byte[] Png = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 4, 5 };

    /// <summary>A zip with a manifest that matches it, unless told otherwise.</summary>
    private static byte[] Zip(
        (string Name, byte[] Data)[] files,
        Func<string, byte[], (long Size, string Sha)>? claim = null,
        string[]? unlisted = null,
        string version = "1.2.3",
        object? createdAt = null)
    {
        claim ??= (_, data) => (data.Length, Convert.ToHexString(SHA256.HashData(data)).ToLowerInvariant());
        using var bytes = new MemoryStream();
        using (var zip = new ZipArchive(bytes, ZipArchiveMode.Create, leaveOpen: true))
        {
            void Add(string name, byte[] data)
            {
                using var entry = zip.CreateEntry(name).Open();
                entry.Write(data);
            }
            foreach (var (name, data) in files) Add(name, data);
            foreach (var name in unlisted ?? Array.Empty<string>()) Add(name, new byte[] { 1 });
            Add("manifest.json", JsonSerializer.SerializeToUtf8Bytes(new
            {
                id = "../../elsewhere",
                createdBy = "somebody",
                turnOneVersion = version,
                createdAt,
                parts = new[] { new { id = "postgres", state = "done" }, new { id = "uploads", state = "done" } },
                files = files.Select(f => new { path = f.Name, sizeBytes = claim(f.Name, f.Data).Size, sha256 = claim(f.Name, f.Data).Sha }),
            }));
        }
        return bytes.ToArray();
    }

    private static (string, byte[]) Dump => ("postgres.dump", "PGDMP"u8.ToArray());

    private static async Task<BackupDto> SendAsync(BackupHarness h, byte[] file, int chunk = 1000)
    {
        h.Time.Now += TimeSpan.FromSeconds(1);
        var id = h.Uploading.Begin("mine.zip", file.Length);
        for (var at = 0; at < file.Length; at += chunk)
            await h.Uploading.AppendAsync(id, at, new MemoryStream(file, at, Math.Min(chunk, file.Length - at)), default);
        h.Service.FinishUpload(id, "admin").Result.Should().Be(FinishUploadResult.Started);
        await h.Service.RunAsync(id, CancellationToken.None);
        return h.Service.Find(id)!;
    }

    // ---- receiving ----

    private sealed class BreakingStream : MemoryStream
    {
        private bool _given;
        public BreakingStream() : base(new byte[10]) { }
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken ct = default)
        {
            if (_given) throw new IOException("the connection went away");
            _given = true;
            buffer.Span[..4].Fill(9);
            return ValueTask.FromResult(4);
        }
    }

    [Fact]
    public async Task A_Piece_Is_Written_Whole_Or_Not_At_All_And_A_Retry_Is_Harmless()
    {
        using var h = new BackupHarness();
        var id = h.Uploading.Begin("a.zip", 20);
        MemoryStream Piece(byte value, int length) => new(Enumerable.Repeat(value, length).ToArray());

        (await h.Uploading.AppendAsync(id, 0, Piece(1, 10), default)).Should().Be((AppendResult.Appended, 10));
        (await h.Uploading.AppendAsync(id, 0, Piece(1, 10), default)).Should().Be((AppendResult.WrongOffset, 10));
        (await h.Uploading.AppendAsync(id, 15, Piece(1, 5), default)).Should().Be((AppendResult.WrongOffset, 10));
        (await h.Uploading.AppendAsync(id, 10, Piece(2, 11), default)).Should().Be((AppendResult.TooBig, 10));
        await FluentActions.Awaiting(() => h.Uploading.AppendAsync(id, 10, new BreakingStream(), default)).Should().ThrowAsync<IOException>();
        new FileInfo(h.Store.UploadPath(id)).Length.Should().Be(10);

        h.Uploading.TakeFinished(id, out var missing).Should().BeNull();
        missing.Should().BeTrue();

        (await h.Uploading.AppendAsync(id, 10, Piece(3, 10), default)).Should().Be((AppendResult.Appended, 20));
        File.ReadAllBytes(h.Store.UploadPath(id)).Should().Equal(Enumerable.Repeat((byte)1, 10).Concat(Enumerable.Repeat((byte)3, 10)));
    }

    [Fact]
    public async Task A_Second_Writer_Is_Turned_Away_While_A_Piece_Is_Arriving()
    {
        using var h = new BackupHarness();
        var id = h.Uploading.Begin("a.zip", 20);
        var pipe = new System.IO.Pipelines.Pipe();
        var first = h.Uploading.AppendAsync(id, 0, pipe.Reader.AsStream(), default);

        (await h.Uploading.AppendAsync(id, 0, new MemoryStream(new byte[5]), default)).Result.Should().Be(AppendResult.Busy);

        await pipe.Writer.WriteAsync(new byte[5]);
        await pipe.Writer.CompleteAsync();
        (await first).Should().Be((AppendResult.Appended, 5));
    }

    [Fact]
    public async Task An_Unfinished_Upload_Goes_After_A_Day_Or_When_Another_Starts_Or_At_Start()
    {
        using var h = new BackupHarness();
        var first = h.Uploading.Begin("a.zip", 20);
        var second = h.Uploading.Begin("b.zip", 20);
        File.Exists(h.Store.UploadPath(first)).Should().BeFalse();
        (await h.Uploading.AppendAsync(first, 0, new MemoryStream(new byte[1]), default)).Result.Should().Be(AppendResult.Unknown);

        h.Time.Now += TimeSpan.FromHours(24);
        h.Uploading.Sweep();
        File.Exists(h.Store.UploadPath(second)).Should().BeFalse();

        File.WriteAllText(h.Store.UploadPath("20260101-000000-abcd"), "left by a restart");
        h.Service.RecoverInterrupted();
        h.FileNames().Should().BeEmpty();
    }

    // ---- checking what was sent ----

    [Fact]
    public async Task A_Backup_Made_Here_Can_Be_Sent_Back()
    {
        using var h = new BackupHarness();
        File.WriteAllBytes(Path.Combine(h.Uploads, "a.png"), Png);
        var made = await h.MakeAsync();
        var file = File.ReadAllBytes(h.Store.ZipPath(made.Id));

        var sent = await SendAsync(h, file);

        sent.State.Should().Be("ready");
        sent.Id.Should().NotBe(made.Id);
        sent.Origin.Should().Be("uploaded");
        sent.OriginDetail.Should().Be("mine.zip");
        sent.TurnOneVersion.Should().Be("1.2.3");
        sent.Sha256.Should().Be(made.Sha256);
        sent.IsComplete.Should().BeTrue();
        sent.Restore.IsPossible.Should().BeTrue();
        sent.Parts.Select(p => p.State).Should().Equal("done", "done", "done");
        h.Tools.DumpsRead.Should().OnlyContain(d => d == "PGDMP-dump").And.HaveCount(2);
        h.Service.OpenZip(sent.Id).Should().NotBeNull().And.Subject.As<Stream>().Dispose();
    }

    private static async Task RefusedAsync(BackupHarness h, byte[] file, string reason)
    {
        var sent = await SendAsync(h, file);

        sent.State.Should().Be("failed");
        sent.Problem.Should().Contain(reason);
        sent.Restore.IsPossible.Should().BeFalse();
        h.FileNames().Should().Contain($"{sent.Id}.json").And.OnlyContain(n => n.EndsWith(".json"), "the file is deleted");
    }

    [Theory]
    [InlineData("../evil")]
    [InlineData("uploads/../evil.png")]
    [InlineData("/etc/passwd")]
    [InlineData("uploads\\evil.png")]
    [InlineData("C:/evil.png")]
    [InlineData("uploads/C:evil.png")]
    [InlineData("uploads//x.png")]
    [InlineData("uploads/folder/")]
    [InlineData("influx/a/b")]
    [InlineData("web.config")]
    public async Task A_Zip_With_A_Name_A_Backup_Never_Has_Is_Refused(string name)
    {
        using var h = new BackupHarness();

        await RefusedAsync(h, Zip(new[] { Dump, (name, Png) }), "a file a backup never has");
    }

    [Fact]
    public async Task A_Zip_With_The_Same_Name_Twice_Is_Refused()
    {
        using var h = new BackupHarness();

        await RefusedAsync(h, Zip(new[] { Dump, ("uploads/a.png", Png) }, unlisted: new[] { "uploads/A.png" }), "the same file twice");
    }

    [Fact]
    public async Task Files_That_Do_Not_Match_The_Manifest_Are_Refused()
    {
        using var h = new BackupHarness();
        var other = new string('0', 64);

        await RefusedAsync(h, Zip(new[] { Dump }, (_, d) => (d.Length, other)), "doesn't match its manifest.json");
        await RefusedAsync(h, Zip(new[] { Dump }, unlisted: new[] { "uploads/extra.png" }), "doesn't match its manifest.json");
        // A bomb: far more inside than announced.
        var bomb = new byte[20_000_000];
        await RefusedAsync(h, Zip(new[] { Dump, ("uploads/a.png", bomb) }, (_, d) => (10, other)), "doesn't match its manifest.json");
    }

    [Fact]
    public async Task A_Backup_That_Arrived_Is_Not_Refused_For_The_Room_It_Already_Takes()
    {
        using var h = new BackupHarness();
        var file = Zip(new[] { Dump, ("uploads/a.png", Png) });
        h.FreeBytes = 0;

        (await SendAsync(h, file)).State.Should().Be("ready");
    }

    [Fact]
    public async Task Something_That_Would_Be_Served_But_Is_Not_A_Picture_Is_Refused()
    {
        using var h = new BackupHarness();

        await RefusedAsync(h, Zip(new[]
        {
            Dump,
            ("uploads/page.html", Png),
            ("uploads/script.png", "<svg onload=alert(1)>"u8.ToArray()),
            ("uploads/fine.png", Png),
        }), "2 of its uploaded files aren't pictures");
    }

    [Fact]
    public async Task What_Is_Not_A_Backup_Is_Refused()
    {
        using var h = new BackupHarness();
        await RefusedAsync(h, "hello, not a zip"u8.ToArray(), "isn't a zip");

        using var bytes = new MemoryStream();
        using (var zip = new ZipArchive(bytes, ZipArchiveMode.Create, leaveOpen: true)) zip.CreateEntry("postgres.dump");
        await RefusedAsync(h, bytes.ToArray(), "no manifest.json");

        h.Tools.DumpList = "210; 1259 1 TABLE public Orders shop\n";
        await RefusedAsync(h, Zip(new[] { Dump }), "isn't a Turn One database");

        h.Tools.RestoreExit = 1;
        await RefusedAsync(h, Zip(new[] { Dump }), "can't be read");
    }

    [Fact]
    public async Task A_Dump_From_A_Newer_Turn_One_Is_Kept_But_Cannot_Be_Restored()
    {
        using var h = new BackupHarness();
        h.Tools.DumpMigrations.Add("29991231000000_FromTheFuture");

        var sent = await SendAsync(h, Zip(new[] { Dump }, version: "<b>99</b>"));

        sent.State.Should().Be("ready");
        sent.TurnOneVersion.Should().BeNull("only something that looks like a version is shown");
        sent.Restore.IsPossible.Should().BeFalse();
        sent.Restore.Problem.Should().Be("It comes from a newer Turn One than this one.");
        h.Service.Find(sent.Id)!.Restore.IsPossible.Should().BeFalse("the verdict is kept");
    }

    [Theory]
    [InlineData("2026-11-02T08:30:00Z", "2026-11-02T08:30:00Z")]
    [InlineData("2026-12-24T10:00:00Z", "2026-12-24T10:00:00Z")]
    [InlineData("2027-01-05T00:00:00Z", null)]
    [InlineData("0001-01-01T00:00:00Z", null)]
    [InlineData("yesterday", null)]
    [InlineData(12345, null)]
    [InlineData(null, null)]
    public async Task An_Uploaded_Backup_Says_When_Its_Data_Is_From_Only_If_That_Could_Be_True(object? claimed, string? shown)
    {
        using var h = new BackupHarness();

        var sent = await SendAsync(h, Zip(new[] { Dump }, createdAt: claimed));

        sent.State.Should().Be("ready");
        sent.DataFrom.Should().Be(shown == null ? null : DateTime.Parse(shown).ToUniversalTime());
        h.Service.Find(sent.Id)!.DataFrom.Should().Be(sent.DataFrom);
    }

    [Fact]
    public async Task What_Was_Made_Or_Copied_Here_Has_Data_From_When_It_Was_Made()
    {
        using var h = new BackupHarness();
        var made = await h.MakeAsync("uploads");
        var copy = await CopyAsync(h, Copy());
        using var held = h.Service.TryReserve();
        var safety = await h.Service.MakeSafetyBackupAsync(new[] { "uploads" }, "admin", default);

        foreach (var backup in new[] { made, copy, safety }) backup.DataFrom.Should().Be(backup.CreatedAt);
    }

    // ---- copying ----

    private static CopyBackupRequest Copy(string? influx = null) => new()
    {
        Postgres = new CopyPostgresDto
        {
            Host = "db.example.com", Database = "turnone", Username = "copy_reader", Password = "other-db-secret", Ssl = "require",
        },
        Influx = influx == null ? null : new CopyInfluxDto { Url = influx, Token = "other-influx-secret" },
    };

    private static async Task<BackupDto> CopyAsync(BackupHarness h, CopyBackupRequest request)
    {
        var (plan, refused, noRoom) = await h.Service.PrepareCopyAsync(request, default);
        refused.Should().BeNull();
        noRoom.Should().BeNull();
        h.Time.Now += TimeSpan.FromSeconds(1);
        var started = h.Service.TryStartCopy(plan!, "admin")!;
        await h.Service.RunAsync(started.Id, CancellationToken.None);
        return h.Service.Find(started.Id)!;
    }

    [Fact]
    public async Task A_Copy_Is_A_Backup_Of_The_Other_Database_And_Keeps_No_Credentials()
    {
        using var h = new BackupHarness();

        var copy = await CopyAsync(h, Copy("https://influx.example.com/"));

        copy.State.Should().Be("ready");
        copy.Origin.Should().Be("copied");
        copy.OriginDetail.Should().Be("turnone on db.example.com");
        copy.TurnOneVersion.Should().BeNull();
        copy.Restore.IsPossible.Should().BeTrue();
        copy.Parts.Select(p => p.State).Should().Equal("done", "done", "skipped");

        var dump = h.Tools.Calls.Single(c => c.FileName == "pg_dump" && c.Arguments.Count > 1);
        dump.Arguments.Should().Contain(new[] { "--host=db.example.com", "--username=copy_reader" });
        dump.Environment["PGPASSWORD"].Should().Be("other-db-secret");
        dump.Environment["PGSSLMODE"].Should().Be("require");
        var influx = h.Tools.Calls.Single(c => c.Arguments[0] == "backup");
        influx.Arguments.Should().Contain("https://influx.example.com");
        influx.Environment["INFLUX_TOKEN"].Should().Be("other-influx-secret");

        using var zip = ZipFile.OpenRead(h.Store.ZipPath(copy.Id));
        var written = zip.Entries.Select(e => new StreamReader(e.Open()).ReadToEnd())
            .Append(File.ReadAllText(Path.Combine(h.Options.Directory, $"{copy.Id}.json")));
        foreach (var text in written)
            text.Should().NotContain("other-db-secret").And.NotContain("other-influx-secret").And.NotContain("copy_reader");
    }

    [Fact]
    public async Task What_The_Other_Server_Says_Is_Shown_Without_Its_Secrets()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpExit = 1;
        h.Tools.PgDumpError = "password authentication failed for user \"copy_reader\" (other-db-secret)";

        var copy = await CopyAsync(h, Copy());

        copy.State.Should().Be("failed");
        copy.Parts[0].Problem.Should().Contain("authentication failed").And.NotContain("copy_reader").And.NotContain("other-db-secret");

        h.Others.Fails = new InvalidOperationException("no route for copy_reader with other-db-secret");
        var (_, refused, _) = await h.Service.PrepareCopyAsync(Copy(), default);
        refused.Should().StartWith("The other database can't be reached").And.NotContain("copy_reader").And.NotContain("other-db-secret");
    }

    [Fact]
    public async Task A_Server_That_Is_Not_There_Is_Said_Plainly()
    {
        using var h = new BackupHarness();
        h.Others.Fails = new System.Net.Sockets.SocketException(11);

        var (_, refused, _) = await h.Service.PrepareCopyAsync(Copy(), default);

        refused.Should().Be("The other database can't be reached: No database server answers at that host and port.");
    }

    [Fact]
    public async Task A_Copy_Is_Refused_Before_It_Starts_When_It_Cannot_Work()
    {
        using var h = new BackupHarness();
        async Task<string?> Why(CopyBackupRequest r) => (await h.Service.PrepareCopyAsync(r, default)).Refused;

        h.Others.IsTurnOne = false;
        (await Why(Copy())).Should().Be("That isn't a Turn One database.");
        h.Others.IsTurnOne = true;
        h.Others.IsOwn = true;
        (await Why(Copy())).Should().Contain("the database this server uses");
        h.Others.IsOwn = false;
        h.Tools.PgDumpVersion = "16.4";
        (await Why(Copy())).Should().Contain("older than PostgreSQL 17");
        h.Tools.PgDumpVersion = "17.4";
        h.Time.Now += TimeSpan.FromMinutes(2);
        h.OtherInflux.Server.Down = true;
        (await Why(Copy("http://influx.test:8086"))).Should().Be("The other InfluxDB can't be reached.");

        h.FreeBytes = 100;
        (await h.Service.PrepareCopyAsync(Copy(), default)).NoRoom.Should().StartWith("A copy needs about 1.1 GB");
        h.FileNames().Should().BeEmpty();
    }

    [Theory]
    [InlineData("host=evil dbname=x", "db", "user", null)]
    [InlineData("db.test", "dbname=x host=evil", "user", null)]
    [InlineData("db.test", "postgresql://evil/x", "user", null)]
    [InlineData("a,b", "db", "user", null)]
    [InlineData("db.test", "db", "user", "file:///etc")]
    [InlineData("db.test", "db", "user", "http://name:pw@influx.test")]
    [InlineData("", "db", "user", null)]
    public void Fields_That_Would_Mean_Something_Else_Are_Refused(string host, string database, string user, string? influx)
    {
        var request = Copy(influx);
        request.Postgres!.Host = host;
        request.Postgres.Database = database;
        request.Postgres.Username = user;

        BackupService.WhyNotCopyFields(request).Should().NotBeNull();
    }

    [Fact]
    public async Task A_Copy_Whose_Details_Are_Gone_Never_Falls_Back_To_This_Database()
    {
        using var h = new BackupHarness();
        var (plan, _, _) = await h.Service.PrepareCopyAsync(Copy(), default);
        var started = h.Service.TryStartCopy(plan!, "admin")!;
        await h.Service.RunAsync(started.Id, CancellationToken.None);
        started = h.Service.Find(started.Id)!;
        started.State = "running";
        h.Store.Save(started);
        h.Tools.Calls.Clear();

        await h.Service.RunAsync(started.Id, CancellationToken.None);

        h.Tools.Calls.Should().BeEmpty();
    }

    // ---- which tool ----

    private sealed class Versions : IToolRunner
    {
        public Task<ToolResult> RunAsync(ToolCall call, Stream? output, CancellationToken ct)
        {
            var folder = Path.GetFileName(Path.GetDirectoryName(call.FileName)!);
            if (!folder.StartsWith("pg", StringComparison.Ordinal)) throw new ToolMissingException(call.FileName, new IOException());
            return Task.FromResult(new ToolResult(0, $"{Path.GetFileNameWithoutExtension(call.FileName)} (PostgreSQL) {folder[2..]}.1", ""));
        }
    }

    [Theory]
    [InlineData(15, 16)]
    [InlineData(16, 16)]
    [InlineData(17, 17)]
    [InlineData(18, 18)]
    [InlineData(19, null)]
    public async Task The_Tool_Of_The_Same_Major_Is_Used_Else_The_Oldest_Newer_One(int wanted, int? used)
    {
        var tools = new PostgresTools(
            new BackupOptions { Directory = "", UploadsDirectory = "", PgToolsDirectories = new[] { "/x/pg18", "/x/pg16", "/x/pg17" } },
            new Versions(), TimeProvider.System);

        (await tools.DumpForAsync(wanted, default))?.Major.Should().Be(used);
        (await tools.RestoreForAsync(wanted, default))?.Major.Should().Be(used);
        (await tools.NewestRestoreAsync(default))!.Path.Should().Contain("pg18").And.Contain("pg_restore");
    }

    [Fact]
    public async Task A_Single_Configured_Pg_Dump_Still_Works_With_Its_Pg_Restore_Beside_It()
    {
        var single = Path.Combine("x", "pg17", "pg_dump");
        var tools = new PostgresTools(new BackupOptions { Directory = "", UploadsDirectory = "", PgDumpPath = single },
            new Versions(), TimeProvider.System);

        (await tools.DumpForAsync(16, default))!.Path.Should().Be(single);
        (await tools.RestoreForAsync(17, default))!.Path.Should().Be(Path.Combine("x", "pg17", "pg_restore"));
    }

    // ---- keeping, and the restore's side ----

    [Fact]
    public async Task What_Is_Brought_In_And_Safety_Backups_Are_Counted_Apart_From_What_Was_Made_Here()
    {
        using var h = new BackupHarness(keep: 2);
        var made = new[] { await h.MakeAsync("uploads"), await h.MakeAsync("uploads") };
        for (var i = 0; i < 2; i++) await SendAsync(h, Zip(new[] { Dump }));
        for (var i = 0; i < 2; i++) await CopyAsync(h, Copy());
        for (var i = 0; i < 3; i++)
        {
            h.Time.Now += TimeSpan.FromSeconds(1);
            using var held = h.Service.TryReserve();
            await h.Service.MakeSafetyBackupAsync(new[] { "uploads" }, "admin", default);
        }

        var kept = h.Store.List();
        kept.Where(b => b.Origin == "made").Select(b => b.Id).Should().BeEquivalentTo(made.Select(b => b.Id));
        kept.Count(b => b.Origin is "uploaded" or "copied").Should().Be(3);
        kept.Count(b => b.Origin == "before_restore").Should().Be(2);
    }

    [Fact]
    public async Task While_Reserved_Nothing_Else_Touches_The_Backups()
    {
        using var h = new BackupHarness();
        var made = await h.MakeAsync("uploads");

        var held = h.Service.TryReserve()!;
        h.Service.TryReserve().Should().BeNull();
        h.Service.TryStart(new[] { "uploads" }, "admin").Should().BeNull();
        h.Service.Delete(made.Id).Should().Be(BackupDeleteResult.Running);
        h.Service.WhyNoUpload(10).Should().StartWith("Something else is running");
        var id = h.Uploading.Begin("a.zip", 0);
        h.Service.FinishUpload(id, "admin").Result.Should().Be(FinishUploadResult.Busy);

        held.Dispose();
        held.Dispose();
        h.Service.TryStart(new[] { "uploads" }, "admin").Should().NotBeNull();
        h.Service.TryReserve().Should().BeNull("one is being made");
    }

    [Fact]
    public async Task A_Safety_Backup_Needs_The_Reservation_And_Removes_Nothing_While_It_Is_Held()
    {
        using var h = new BackupHarness();
        await FluentActions.Awaiting(() => h.Service.MakeSafetyBackupAsync(new[] { "uploads" }, "admin", default))
            .Should().ThrowAsync<InvalidOperationException>();

        var held = h.Service.TryReserve()!;
        var made = new List<BackupDto>();
        for (var i = 0; i < 3; i++)
        {
            h.Time.Now += TimeSpan.FromSeconds(1);
            made.Add(await h.Service.MakeSafetyBackupAsync(new[] { "uploads" }, "admin", default));
        }

        made[0].Origin.Should().Be("before_restore");
        made[0].State.Should().Be("ready");
        made[0].Restore.IsPossible.Should().BeTrue();
        h.Store.List().Should().HaveCount(3, "the oldest may be the one about to be restored");
        h.Service.TryReserve().Should().BeNull("making one doesn't give the reservation up");

        held.Dispose();
        h.Store.List().Select(b => b.Id).Should().Equal(made[2].Id, made[1].Id);
    }

    [Fact]
    public async Task A_Safety_Backup_With_A_Failed_Part_Throws()
    {
        using var h = new BackupHarness();
        h.Influx.Down = true;
        using var held = h.Service.TryReserve();

        await FluentActions.Awaiting(() => h.Service.MakeSafetyBackupAsync(BackupPartIds.All.ToList(), "admin", default))
            .Should().ThrowAsync<InvalidOperationException>().WithMessage("*InfluxDB can't be reached*");
    }

    [Fact]
    public void A_Record_From_Before_These_Fields_Is_Still_Read()
    {
        using var h = new BackupHarness();
        h.Store.EnsureRoot();
        const string id = "20261201-100000-abcd";
        File.WriteAllText(Path.Combine(h.Options.Directory, id + ".json"),
            "{\"id\":\"" + id + "\",\"state\":\"ready\",\"isComplete\":true,\"parts\":[{\"id\":\"postgres\",\"state\":\"done\"}]}");

        var backup = h.Service.Find(id)!;

        backup.Origin.Should().Be("made");
        backup.OriginDetail.Should().BeNull();
        backup.Restore.IsPossible.Should().BeTrue();
    }

    [Fact]
    public async Task A_Tool_Gets_What_Is_Written_To_Its_Input_Even_If_It_Stops_Reading()
    {
        var call = OperatingSystem.IsWindows()
            ? new ToolCall("findstr", new[] { "." }, new Dictionary<string, string>())
            : new ToolCall("cat", Array.Empty<string>(), new Dictionary<string, string>());
        var read = await new ProcessToolRunner().RunAsync(
            call with { Input = (s, ct) => s.WriteAsync("hello\n"u8.ToArray(), ct).AsTask() }, null, default);
        read.Output.Trim().Should().Be("hello");

        var ignores = OperatingSystem.IsWindows()
            ? new ToolCall("cmd.exe", new[] { "/c", "exit 0" }, new Dictionary<string, string>())
            : new ToolCall("true", Array.Empty<string>(), new Dictionary<string, string>());
        var ignored = await new ProcessToolRunner().RunAsync(
            ignores with { Input = (s, ct) => s.WriteAsync(new byte[20_000_000], ct).AsTask() }, null, default);
        ignored.ExitCode.Should().Be(0);
    }

    [Theory]
    [InlineData("28P01", "The user name or password isn't right, or that user may not connect from here.")]
    [InlineData("28000", "The user name or password isn't right, or that user may not connect from here.")]
    [InlineData("3D000", "There is no database with that name on it.")]
    [InlineData("42501", "That user isn't allowed to read it.")]
    [InlineData("53300", "too many clients, *** included")]
    public void What_The_Other_Database_Answers_Is_Said_In_Words(string state, string words) =>
        BackupService.WhyRefused(new Npgsql.PostgresException("too many clients, s3cret included", "FATAL", "FATAL", state), new[] { "s3cret" })
            .Should().Be(words);
}
