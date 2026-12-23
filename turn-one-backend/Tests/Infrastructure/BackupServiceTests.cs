using System.Diagnostics;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using Application.DTOs;
using FluentAssertions;
using Infrastructure.Services.Backups;
using Tests.Fixtures;

namespace Tests.Infrastructure;

public class BackupServiceTests
{
    private static Dictionary<string, byte[]> Unzip(string path)
    {
        using var zip = ZipFile.OpenRead(path);
        return zip.Entries.ToDictionary(e => e.FullName, e =>
        {
            using var stream = e.Open();
            using var copy = new MemoryStream();
            stream.CopyTo(copy);
            return copy.ToArray();
        });
    }

    private static string Text(byte[] bytes) => System.Text.Encoding.UTF8.GetString(bytes);

    [Fact]
    public async Task A_Backup_Holds_Every_Part_With_Sizes_And_Hashes()
    {
        using var h = new BackupHarness();

        var backup = await h.MakeAsync();

        backup.State.Should().Be("ready");
        backup.IsComplete.Should().BeTrue();
        backup.Problem.Should().BeNull();
        backup.CreatedBy.Should().Be("admin");
        backup.Parts.Select(p => (p.Id, p.State)).Should().Equal(("postgres", "done"), ("influx", "done"), ("uploads", "done"));
        h.FileNames().Should().Equal($"{backup.Id}.json", $"{backup.Id}.zip");

        var zipPath = h.Store.ZipPath(backup.Id);
        backup.SizeBytes.Should().Be(new FileInfo(zipPath).Length);
        backup.Sha256.Should().Be(Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(zipPath))).ToLowerInvariant());

        var entries = Unzip(zipPath);
        entries.Keys.Should().BeEquivalentTo(
            "postgres.dump", "influx/backup.manifest", "uploads/a.png", "RESTORE.txt", "manifest.json");
        Text(entries["RESTORE.txt"]).Should().Contain("pg_restore").And.Contain("influx restore").And.Contain("wwwroot/uploads");

        using var manifest = JsonDocument.Parse(entries["manifest.json"]);
        var root = manifest.RootElement;
        root.GetProperty("turnOneVersion").GetString().Should().Be("1.2.3");
        root.GetProperty("postgres").GetProperty("rowsPerTable").GetProperty("public.Users").GetInt64().Should().Be(3);
        foreach (var file in root.GetProperty("files").EnumerateArray())
        {
            var bytes = entries[file.GetProperty("path").GetString()!];
            file.GetProperty("sizeBytes").GetInt64().Should().Be(bytes.Length);
            file.GetProperty("sha256").GetString().Should().Be(Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant());
        }
    }

    [Fact]
    public async Task A_Failed_Dump_Leaves_No_Half_Dump_In_A_Ready_But_Incomplete_Backup()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpExit = 1;
        h.Tools.PgDumpError = "pg_dump: error: connection lost";

        var backup = await h.MakeAsync();

        backup.State.Should().Be("ready");
        backup.IsComplete.Should().BeFalse();
        backup.Parts[0].State.Should().Be("failed");
        backup.Parts[0].Problem.Should().Contain("connection lost");
        var entries = Unzip(h.Store.ZipPath(backup.Id));
        entries.Keys.Should().NotContain("postgres.dump").And.Contain("uploads/a.png");
        Text(entries["manifest.json"]).Should().Contain("connection lost");
    }

    [Fact]
    public async Task An_Unreachable_InfluxDB_Fails_Only_Its_Part()
    {
        using var h = new BackupHarness();
        h.Influx.Down = true;

        var backup = await h.MakeAsync();

        backup.IsComplete.Should().BeFalse();
        backup.Parts[1].Problem.Should().Be("InfluxDB can't be reached.");
        backup.Parts.Count(p => p.State == "done").Should().Be(2);
    }

    [Fact]
    public async Task When_Everything_Fails_The_Backup_Is_Failed_And_Only_Its_Record_Is_Left()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpExit = 1;
        h.Tools.InfluxExit = 1;

        var backup = await h.MakeAsync("postgres", "influx");

        backup.State.Should().Be("failed");
        backup.SizeBytes.Should().Be(0);
        backup.Sha256.Should().BeNull();
        backup.Parts[2].State.Should().Be("skipped");
        h.FileNames().Should().Equal($"{backup.Id}.json");
    }

    [Fact]
    public async Task A_Cancelled_Run_Leaves_No_Half_Zip()
    {
        using var h = new BackupHarness();
        using var stop = new CancellationTokenSource();
        h.Tools.DuringDump = ct => { stop.Cancel(); ct.ThrowIfCancellationRequested(); return Task.CompletedTask; };
        var started = h.Service.TryStart(BackupPartIds.All.ToList(), "admin")!;

        await h.Service.RunAsync(started.Id, stop.Token);

        h.Service.Find(started.Id)!.State.Should().Be("failed");
        h.FileNames().Should().Equal($"{started.Id}.json");
        h.Service.TryStart(BackupPartIds.All.ToList(), "admin").Should().NotBeNull();
    }

    [Fact]
    public async Task Only_One_Is_Made_At_A_Time_And_A_Running_One_Cannot_Be_Deleted()
    {
        using var h = new BackupHarness();
        var first = h.Service.TryStart(BackupPartIds.All.ToList(), "admin")!;

        h.Service.TryStart(BackupPartIds.All.ToList(), "admin").Should().BeNull();
        h.Service.Delete(first.Id).Should().Be(BackupDeleteResult.Running);

        await h.Service.RunAsync(first.Id, CancellationToken.None);
        h.Service.Delete(first.Id).Should().Be(BackupDeleteResult.Deleted);
        h.FileNames().Should().BeEmpty();
    }

    [Fact]
    public async Task Only_The_Newest_Are_Kept_And_Failures_Do_Not_Push_Good_Ones_Out()
    {
        using var h = new BackupHarness(keep: 2);
        var first = await h.MakeAsync("uploads");
        var second = await h.MakeAsync("uploads");

        h.Tools.PgDumpExit = 1;
        for (var i = 0; i < 4; i++) await h.MakeAsync("postgres");

        h.Store.List().Where(b => b.State == "ready").Select(b => b.Id).Should().Equal(second.Id, first.Id);
        h.Store.List().Count(b => b.State == "failed").Should().Be(2);

        var third = await h.MakeAsync("uploads");

        h.Store.List().Where(b => b.State == "ready").Select(b => b.Id).Should().Equal(third.Id, second.Id);
        File.Exists(h.Store.ZipPath(first.Id)).Should().BeFalse();
    }

    [Theory]
    [InlineData(3, 3)]
    [InlineData(1, 2)]
    public async Task The_Newest_Complete_Backup_Outlives_Newer_Incomplete_Ones(int keep, int left)
    {
        using var h = new BackupHarness(keep);
        var complete = await h.MakeAsync();
        h.Influx.Down = true;

        var incomplete = new List<string>();
        for (var i = 0; i < 5; i++) incomplete.Add((await h.MakeAsync()).Id);

        var ids = h.Store.List().Select(b => b.Id).ToList();
        ids.Should().HaveCount(left).And.Contain(complete.Id).And.StartWith(incomplete[^1]);
        File.Exists(h.Store.ZipPath(complete.Id)).Should().BeTrue();
    }

    [Fact]
    public async Task A_Backup_With_Every_Part_Is_Preferred_Over_A_Newer_Partial_Choice()
    {
        using var h = new BackupHarness(keep: 2);
        var everything = await h.MakeAsync();
        await h.MakeAsync("uploads");
        h.Influx.Down = true;

        for (var i = 0; i < 3; i++) await h.MakeAsync();

        h.Store.List().Select(b => b.Id).Should().HaveCount(2).And.Contain(everything.Id);
    }

    [Theory]
    [InlineData("Error: failed to backup KV and SQL: 401 Unauthorized: unauthorized access", true)]
    [InlineData("Error: 403 Forbidden: insufficient permissions", true)]
    [InlineData("Error: open /app/backups/x: permission denied", false)]
    public async Task A_Refused_Influx_Token_Is_Said_In_Words(string error, bool refused)
    {
        using var h = new BackupHarness();
        h.Tools.InfluxExit = 1;
        h.Tools.InfluxError = error;

        var backup = await h.MakeAsync("influx");

        var words = "The InfluxDB token may not read everything: a backup needs the operator token.";
        if (refused) backup.Parts[1].Problem.Should().Be(words);
        else backup.Parts[1].Problem.Should().StartWith("influx backup failed:").And.Contain("permission denied");
    }

    [Fact]
    public async Task Restore_Instructions_Name_The_Version_That_Made_The_Dump()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpVersion = "18.7";

        var backup = await h.MakeAsync("postgres");

        var text = Text(Unzip(h.Store.ZipPath(backup.Id))["RESTORE.txt"]);
        text.Should().Contain("pg_dump 18.7 made this file: pg_restore has to be major version 18 (the same) or newer.")
            .And.Contain("--entrypoint pg_restore api").And.Contain("< postgres.dump").And.Contain("settings it doesn't know");
    }

    [Fact]
    public void A_Backup_Interrupted_By_A_Restart_Is_Marked_Failed_And_Cleared_Away()
    {
        using var h = new BackupHarness();
        var started = h.Service.TryStart(BackupPartIds.All.ToList(), "admin")!;
        File.WriteAllText(h.Store.PartialPath(started.Id), "half");
        Directory.CreateDirectory(h.Store.TempPath(started.Id));
        File.WriteAllText(h.Store.PartialPath("20260101-000000-abcd"), "orphan");

        h.Service.RecoverInterrupted();

        var backup = h.Service.Find(started.Id)!;
        backup.State.Should().Be("failed");
        backup.Problem.Should().Be("The server restarted while this was being made.");
        backup.Parts.Should().OnlyContain(p => p.State == "failed");
        h.FileNames().Should().Equal($"{started.Id}.json");
    }

    [Fact]
    public async Task Secrets_Stay_Out_Of_Arguments_Problems_And_Files()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpExit = 1;
        h.Tools.PgDumpError = $"error: password={BackupHarness.DbPassword} rejected for {BackupHarness.DbPassword}";
        h.Tools.InfluxExit = 1;
        h.Tools.InfluxError = $"Error: unauthorized token {BackupHarness.InfluxToken}";

        var backup = await h.MakeAsync();

        var shown = h.Tools.Calls.SelectMany(c => c.Arguments)
            .Concat(backup.Parts.Select(p => p.Problem ?? ""))
            .Append(File.ReadAllText(Path.Combine(h.Options.Directory, $"{backup.Id}.json")))
            .Concat(Unzip(h.Store.ZipPath(backup.Id)).Values.Select(Text));
        foreach (var text in shown)
            text.Should().NotContain(BackupHarness.DbPassword).And.NotContain(BackupHarness.InfluxToken);

        h.Tools.Calls.Should().Contain(c => c.Environment.GetValueOrDefault("PGPASSWORD") == BackupHarness.DbPassword);
        h.Tools.Calls.Should().Contain(c => c.Environment.GetValueOrDefault("INFLUX_TOKEN") == BackupHarness.InfluxToken);
    }

    [Fact]
    public async Task The_Dump_Uses_The_Snapshot_The_Rows_Were_Counted_In()
    {
        using var h = new BackupHarness();

        await h.MakeAsync("postgres");

        var dump = h.Tools.Calls.Single(c => c.FileName == "pg_dump" && c.Arguments.Count > 1);
        dump.Arguments.Should().Contain(new[]
        {
            "--format=custom", "--no-owner", "--no-privileges", "--snapshot=00000003-1", "--host=db.test", "--dbname=turnone",
        });
        dump.Environment["PGSSLMODE"].Should().Be("prefer");
    }

    [Fact]
    public async Task A_Pg_Dump_Older_Than_The_Server_Makes_The_Source_Unavailable()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpVersion = "16.4";

        var overview = await h.Service.GetOverviewAsync(CancellationToken.None);

        overview.Sources.Select(s => s.Id).Should().Equal("postgres", "influx", "uploads");
        overview.Sources[0].IsAvailable.Should().BeFalse();
        overview.Sources[0].Problem.Should().Contain("older than PostgreSQL 17");
        overview.Sources[0].Detail.Should().Be("2 tables, PostgreSQL 17.2");
        overview.Sources[1].Detail.Should().Be("InfluxDB 2.7.11");
        overview.Sources[2].Detail.Should().Be("1 file");
        overview.Keep.Should().Be(5);
    }

    [Fact]
    public async Task An_Influx_Cli_Without_A_Version_Number_Is_Still_Installed()
    {
        using var h = new BackupHarness();
        h.Tools.InfluxVersionOutput = "Influx CLI dev (git: a79a2a1b7b) build_date: 2024-04-16T14:34:32Z";

        var overview = await h.Service.GetOverviewAsync(CancellationToken.None);
        var backup = await h.MakeAsync("influx");

        overview.Sources[1].IsAvailable.Should().BeTrue();
        backup.IsComplete.Should().BeTrue();
        using var manifest = JsonDocument.Parse(Unzip(h.Store.ZipPath(backup.Id))["manifest.json"]);
        manifest.RootElement.GetProperty("influx").GetProperty("cliVersion").GetString().Should().Be("dev");
    }

    [Fact]
    public async Task A_Pg_Dump_Whose_Version_Cannot_Be_Read_Is_Not_Used()
    {
        using var h = new BackupHarness();
        h.Tools.PgDumpVersion = "dev";

        var backup = await h.MakeAsync("postgres");

        backup.Parts[0].Problem.Should().Be("The version of pg_dump on the server can't be read.");
        h.Tools.Calls.Should().NotContain(c => c.Arguments.Contains("--format=custom"));
    }

    [Fact]
    public async Task The_Overview_Fails_Softly()
    {
        using var h = new BackupHarness();
        h.Postgres.Fails = new InvalidOperationException("no server");
        h.Influx.Down = true;

        var overview = await h.Service.GetOverviewAsync(CancellationToken.None);

        overview.Sources[0].Problem.Should().Be("The database can't be reached.");
        overview.Sources[1].Problem.Should().Be("InfluxDB can't be reached.");
        overview.Sources[2].IsAvailable.Should().BeTrue();
    }

    [Fact]
    public async Task Links_In_The_Uploads_Folder_Are_Not_Followed()
    {
        using var h = new BackupHarness();
        var outside = Directory.CreateDirectory(Path.Combine(h.Base, "outside")).FullName;
        File.WriteAllText(Path.Combine(outside, "secret.txt"), "not an upload");
        var link = Path.Combine(h.Uploads, "out");
        if (OperatingSystem.IsWindows())
        {
            // A junction needs no special rights, unlike a symbolic link.
            using var mklink = Process.Start(new ProcessStartInfo("cmd.exe", $"/c mklink /J \"{link}\" \"{outside}\"")
            {
                RedirectStandardOutput = true,
            })!;
            mklink.WaitForExit();
        }
        else Directory.CreateSymbolicLink(link, outside);
        Directory.Exists(link).Should().BeTrue();

        var backup = await h.MakeAsync("uploads");

        var entries = Unzip(h.Store.ZipPath(backup.Id));
        entries.Keys.Should().NotContain(k => k.Contains("secret"));
        Text(entries["manifest.json"]).Should().Contain("uploads/out");
        backup.Parts[2].Problem.Should().Contain("not followed");
        Directory.Delete(link);
    }

    [Theory]
    [InlineData("20261223-141502-3fa9", true)]
    [InlineData("../20261223-141502-3fa9", false)]
    [InlineData("20261223-141502-3fa9/..", false)]
    [InlineData("20261223-141502-3fa9\n", false)]
    [InlineData("20261223-141502-3FA9", false)]
    [InlineData("..", false)]
    [InlineData("C:\\windows", false)]
    [InlineData("", false)]
    public void Only_A_Server_Made_Id_Is_Accepted(string id, bool accepted)
    {
        using var h = new BackupHarness();

        BackupStore.IsId(id).Should().Be(accepted);
        h.Service.Find(id).Should().BeNull();
        if (!accepted) FluentActions.Invoking(() => h.Store.ZipPath(id)).Should().Throw<ArgumentException>();
    }

    [Fact]
    public void A_Ticket_Works_Once_For_A_Minute_And_For_Its_Own_Backup()
    {
        var time = new BackupHarness.FakeTime();
        var tickets = new BackupTickets(time);
        var admin = Guid.NewGuid();

        var one = tickets.Issue("first", admin);
        var two = tickets.Issue("second", admin);

        one.Should().HaveLength(43).And.NotBe(two);
        tickets.Redeem("something-else").Should().BeNull();
        tickets.Redeem(two)!.BackupId.Should().Be("second");
        tickets.Redeem(one)!.BackupId.Should().Be("first");
        tickets.Redeem(one).Should().BeNull();

        var late = tickets.Issue("first", admin);
        time.Now += TimeSpan.FromSeconds(61);
        tickets.Redeem(late).Should().BeNull();
    }

    [Fact]
    public async Task A_Part_That_Takes_Too_Long_Fails_And_The_Others_Still_Run()
    {
        using var h = new BackupHarness(partTimeout: TimeSpan.FromSeconds(0.6));
        h.Tools.DuringDump = ct => Task.Delay(Timeout.Infinite, ct);

        var backup = await h.MakeAsync();

        backup.State.Should().Be("ready");
        backup.Parts[0].Problem.Should().Be("Backing up postgres took longer than 0.01 minutes and was stopped.");
        backup.Parts.Skip(1).Should().OnlyContain(p => p.State == "done");
        Unzip(h.Store.ZipPath(backup.Id)).Keys.Should().NotContain("postgres.dump");
        h.Service.TryStart(BackupPartIds.All.ToList(), "admin").Should().NotBeNull();
    }

    [Fact]
    public async Task A_Backup_Is_Refused_When_There_Clearly_Is_No_Room()
    {
        using var h = new BackupHarness { FreeBytes = null };
        var all = BackupPartIds.All.ToList();
        h.Postgres.Size = 5L << 30;
        (await h.Service.WhyNoRoomAsync(all, default)).Should().BeNull("unknown free space doesn't block");

        h.FreeBytes = 2L << 30;
        (await h.Service.WhyNoRoomAsync(all, default)).Should().Be("A backup needs about 6.1 GB and the server has 2 GB free.");
        (await h.Service.WhyNoRoomAsync(new[] { "uploads" }, default)).Should().BeNull();

        h.FreeBytes = 500L << 20;
        (await h.Service.WhyNoRoomAsync(new[] { "uploads" }, default))
            .Should().Be("A backup needs about 1.1 GB and the server has 500 MB free.");
    }

    [Fact]
    public async Task The_Room_Needed_Counts_InfluxDB_Twice_From_The_Last_Backup_That_Has_It()
    {
        using var h = new BackupHarness();
        var made = await h.MakeAsync();
        made.Parts[1].SizeBytes = 3L << 30;
        h.Store.Save(made);
        h.Time.Now += TimeSpan.FromSeconds(1);
        await h.MakeAsync("uploads");
        h.FreeBytes = 6L << 30;

        (await h.Service.WhyNoRoomAsync(new[] { "influx" }, default))
            .Should().Be("A backup needs about 7 GB and the server has 6 GB free.");
    }

    [Fact]
    public async Task A_Hanging_Tool_Is_Killed_When_Its_Time_Is_Up()
    {
        var call = OperatingSystem.IsWindows()
            ? new ToolCall("ping", new[] { "-n", "60", "127.0.0.1" }, new Dictionary<string, string>())
            : new ToolCall("sleep", new[] { "60" }, new Dictionary<string, string>());
        using var limit = new CancellationTokenSource(TimeSpan.FromMilliseconds(500));
        var clock = Stopwatch.StartNew();

        await FluentActions.Awaiting(() => new ProcessToolRunner().RunAsync(call, new MemoryStream(), limit.Token))
            .Should().ThrowAsync<OperationCanceledException>();

        clock.Elapsed.Should().BeLessThan(TimeSpan.FromSeconds(10));
    }

    [Fact]
    public async Task A_Tool_That_Is_Not_There_Is_Reported_As_Missing()
    {
        var call = new ToolCall("no-such-tool-" + Guid.NewGuid().ToString("N"), Array.Empty<string>(), new Dictionary<string, string>());

        await FluentActions.Awaiting(() => new ProcessToolRunner().RunAsync(call, null, CancellationToken.None))
            .Should().ThrowAsync<ToolMissingException>();
    }
}
