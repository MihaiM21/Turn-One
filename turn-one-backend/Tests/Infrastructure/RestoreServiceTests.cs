using Application.DTOs;
using FluentAssertions;
using Infrastructure.Services.Restore;
using Tests.Fixtures;

namespace Tests.Infrastructure;

public class RestoreServiceTests : IDisposable
{
    private readonly RestoreHarness _h = new();

    public void Dispose() => _h.Dispose();

    private void NothingChanged()
    {
        _h.Database.Public.Should().BeEquivalentTo(new Dictionary<string, long> { ["public.Users"] = 7, ["public.OnlyNow"] = 1 });
        _h.Database.Aside.Should().BeEmpty();
        _h.Buckets.Contents.Should().BeEquivalentTo(new Dictionary<string, string> { ["telemetry"] = "current", ["kept"] = "untouched" });
        _h.UploadNames().Should().Equal("old.png");
        _h.Gate.IsClosed.Should().BeFalse();
        _h.Source.Reserved.Should().BeFalse();
        Directory.GetDirectories(_h.Backups).Should().BeEmpty();
    }

    [Fact]
    public async Task All_Three_Parts_Are_Replaced()
    {
        var job = await _h.RunAsync();

        job.State.Should().Be(RestoreStates.Done, job.Problem);
        job.IsChanged.Should().BeTrue();
        job.MustSignIn.Should().BeTrue();
        job.IsClosed.Should().BeFalse();
        job.Step.Should().BeNull();
        job.Parts.Select(p => p.State).Should().AllBe(RestoreStates.Done);
        _h.Database.Public.Should().BeEquivalentTo(new Dictionary<string, long> { ["public.Users"] = 3 });
        _h.Database.Aside.Should().BeEmpty();
        _h.Buckets.Contents.Should().BeEquivalentTo(new Dictionary<string, string>
        {
            ["telemetry"] = "restored", ["extra"] = "restored", ["kept"] = "untouched",
        });
        _h.UploadNames().Should().Equal("new.png");
        _h.Host.ForgotEverything.Should().BeTrue();
        _h.Store.IsTokenTooOld(DateTime.UtcNow.AddMinutes(-1)).Should().BeTrue();
        _h.Store.IsTokenTooOld(DateTime.UtcNow.AddSeconds(2)).Should().BeFalse();
        _h.Source.Reserved.Should().BeFalse();
        Directory.GetDirectories(_h.Backups).Should().BeEmpty();
    }

    [Fact]
    public async Task No_Secret_Is_Passed_As_An_Argument_Or_Kept_In_The_Job_File()
    {
        await _h.RunAsync();

        _h.Tools.Calls.SelectMany(c => c.Arguments).Should().NotContain(a => a.Contains("for-tests"));
        File.ReadAllText(Path.Combine(_h.Backups, "restore-job.json")).Should().NotContain("for-tests");
    }

    [Fact]
    public async Task A_Failed_Safety_Backup_Stops_Before_Anything()
    {
        _h.Source.SafetyFails = true;

        var job = await _h.RunAsync(safetyBackup: true);

        job.State.Should().Be(RestoreStates.Failed);
        job.IsChanged.Should().BeFalse();
        _h.Source.SafetyParts.Should().Equal("postgres", "influx", "uploads");
        _h.Tools.Calls.Should().BeEmpty();
        NothingChanged();
    }

    [Fact]
    public async Task A_Safety_Backup_That_Cannot_Be_Made_Says_Why()
    {
        _h.Source.SafetyThrows = true;

        var job = await _h.RunAsync(safetyBackup: true);

        job.Problem.Should().Be("No room for it.");
        NothingChanged();
    }

    [Fact]
    public async Task A_Dump_From_A_Newer_Turn_One_Is_Not_Restored_Whatever_Made_It()
    {
        _h.Tools.Migration = "29990101000000_NotYet";

        var job = await _h.RunAsync();

        job.Problem.Should().Be("It comes from a newer Turn One than this one.");
        NothingChanged();
    }

    [Theory]
    [InlineData("damaged")]
    [InlineData("unlisted")]
    [InlineData("other schema")]
    public async Task An_Archive_That_Is_Not_Right_Is_Never_Restored(string what)
    {
        if (what == "damaged") _h.WriteZip(breakHash: true);
        if (what == "other schema") _h.Tools.Toc += "3; 2615 3 SCHEMA - elsewhere owner\n";
        if (what == "unlisted")
        {
            using var zip = System.IO.Compression.ZipFile.Open(_h.ZipPath, System.IO.Compression.ZipArchiveMode.Update);
            zip.CreateEntry("uploads/sneaked.png");
        }

        var job = await _h.RunAsync();

        job.State.Should().Be(RestoreStates.Failed);
        job.IsChanged.Should().BeFalse();
        NothingChanged();
    }

    [Theory]
    [InlineData("pg_restore")]
    [InlineData("rows")]
    [InlineData("migration")]
    [InlineData("influx restore")]
    [InlineData("influx gone at preparing")]
    [InlineData("influx gone at the switch")]
    [InlineData("influx dies in the switch")]
    [InlineData("files")]
    public async Task A_Failure_Puts_Everything_Back(string where)
    {
        switch (where)
        {
            case "pg_restore":
                _h.Tools.RestoreExit = 1;
                _h.Tools.RestoreError = "pg_restore: error: could not execute query: ERROR:  broken\nCommand was: CREATE TABLE x;\n";
                break;
            case "rows": _h.Tools.RestoredRows = 2; break;
            case "migration": _h.Host.UpgradeFails = new InvalidOperationException("boom"); break;
            case "influx restore": _h.Tools.InfluxExit = 1; break;
            case "influx gone at preparing": _h.Buckets.Down = true; break;
            case "influx gone at the switch": _h.Tools.DuringRestore = () => _h.Buckets.Down = true; break;
            case "files":
                // A file where the folder for the old files has to be made.
                _h.Tools.DuringRestore = () =>
                    File.WriteAllText(Path.Combine(Directory.GetDirectories(_h.Uploads, ".restore-*").Single(), "old"), "");
                break;
        }
        if (where == "influx dies in the switch")
        {
            // Two renames for "telemetry", then nothing answers until it is back.
            _h.Buckets.DiesAfter = 2;
        }

        var job = await _h.RunAsync();

        job.State.Should().Be(RestoreStates.Failed);
        job.Problem.Should().NotBeNullOrEmpty();
        if (where == "influx dies in the switch")
        {
            job.IsChanged.Should().BeTrue();
            job.IsClosed.Should().BeTrue();
            _h.Start().Outcome.Should().Be(RestoreStartOutcome.Conflict);
            (await _h.Service.RetryRawAsync(default)).Should().BeFalse();
            _h.Buckets.Down = false;
            _h.Buckets.DiesAfter = null;
            (await _h.Service.RetryRawAsync(default)).Should().BeTrue();
            job = _h.Service.Latest()!;
        }
        if (where == "influx gone at the switch")
        {
            _h.Buckets.Down = false;
            await _h.Service.CleanUpBucketsAsync(default);
        }
        if (where == "files") job.Parts.Single(p => p.Id == "uploads").State.Should().Be(RestoreStates.Failed);
        job.IsChanged.Should().BeFalse();
        job.IsClosed.Should().BeFalse();
        NothingChanged();
    }

    [Fact]
    public async Task A_Database_That_Cannot_Be_Put_Back_Keeps_Turn_One_Closed()
    {
        _h.Host.UpgradeFails = new InvalidOperationException("boom");
        _h.Database.MoveBackFails = new InvalidOperationException("no");

        var job = await _h.RunAsync();

        job.IsChanged.Should().BeTrue();
        job.IsClosed.Should().BeTrue();
        job.Problem.Should().Contain("closed");
    }

    [Fact]
    public async Task Work_That_Does_Not_Finish_Stops_The_Restore()
    {
        using var working = await _h.Gate.EnterWorkAsync(default);

        var job = await _h.RunAsync();

        job.State.Should().Be(RestoreStates.Failed);
        job.IsChanged.Should().BeFalse();
        _h.Database.Aside.Should().BeEmpty();
        _h.Gate.IsClosed.Should().BeFalse();
    }

    [Fact]
    public void What_Cannot_Be_Restored_Is_Refused_Before_It_Starts()
    {
        _h.Start(parts: "everything").Outcome.Should().Be(RestoreStartOutcome.BadParts);
        _h.Service.Start(RestoreHarness.BackupId, Array.Empty<string>(), false, Guid.NewGuid(), "a").Outcome
            .Should().Be(RestoreStartOutcome.BadParts);
        _h.Service.Start("../../etc", new[] { "postgres" }, false, Guid.NewGuid(), "a").Outcome.Should().Be(RestoreStartOutcome.NotFound);
        _h.Source.Parts = new[] { "postgres" };
        _h.Start(parts: "influx").Outcome.Should().Be(RestoreStartOutcome.BadParts);

        _h.NotPossible = "It comes from a newer Turn One than this one.";
        _h.Start(parts: "postgres").Should().Match<RestoreStart>(s => s.Outcome == RestoreStartOutcome.Conflict && s.Problem == _h.NotPossible);

        _h.NotPossible = null;
        _h.Source.Busy = true;
        _h.Start(parts: "postgres").Outcome.Should().Be(RestoreStartOutcome.Conflict);

        _h.Source.Busy = false;
        _h.FreeBytes = 1000;
        _h.Start(parts: "postgres").Problem.Should().Contain("free");
        _h.Source.Reserved.Should().BeFalse();
    }

    [Fact]
    public void Only_One_Runs_At_A_Time()
    {
        _h.Start().Outcome.Should().Be(RestoreStartOutcome.Accepted);
        _h.Start().Outcome.Should().Be(RestoreStartOutcome.Conflict);
    }

    // ---- recovery at start ----

    /// <summary>The files as they are when the server dies after a step.</summary>
    private async Task<string> DieAfter(string step)
    {
        var id = _h.Start().Job!.Id;
        // The process is gone: what it held is let go.
        _h.Service.Queue.TryRead(out var run);
        run!.Zip.Dispose();
        run.Reservation.Dispose();
        var record = _h.Store.Read()!;
        var shortId = id[..8];
        var swap = new UploadsSwap(_h.Uploads);
        var steps = new[] { "staged", "aside", "restored", "raw half", "raw", "files aside", "files", "committed in the database", "committed" };
        var reached = Array.IndexOf(steps, step);

        Directory.CreateDirectory(Path.Combine(_h.Uploads, $".restore-{shortId}", "new"));
        File.WriteAllText(Path.Combine(_h.Uploads, $".restore-{shortId}", "new", "new.png"), "new");
        Directory.CreateDirectory(Path.Combine(_h.Backups, $"restore-{shortId}"));
        _h.Buckets.Contents[$"telemetry__new_{shortId}"] = "restored";
        _h.Buckets.Contents[$"extra__new_{shortId}"] = "restored";
        record.AddedBuckets.Add("extra");
        if (reached >= 1) await _h.Database.MoveAsideAsync(id, default);
        if (reached >= 2) _h.Database.Public = new() { ["public.Users"] = 3 };
        if (reached >= 3)
        {
            record.RawSwitchStarted = true;
            await _h.Buckets.RenameAsync("telemetry", $"telemetry__old_{shortId}", default);
        }
        if (reached >= 4)
            foreach (var name in new[] { "telemetry", "extra" })
                await _h.Buckets.RenameAsync($"{name}__new_{shortId}", name, default);
        if (reached == 5)
        {
            Directory.CreateDirectory(Path.Combine(_h.Uploads, $".restore-{shortId}", "old"));
            File.Move(Path.Combine(_h.Uploads, "old.png"), Path.Combine(_h.Uploads, $".restore-{shortId}", "old", "old.png"));
        }
        if (reached >= 6) swap.Switch(shortId);
        if (reached >= 7) await _h.Database.CommitAsync(id, default);
        record.Committed = reached >= 8;
        _h.Store.Save(record);
        return id;
    }

    [Theory]
    [InlineData("staged")]
    [InlineData("aside")]
    [InlineData("restored")]
    [InlineData("raw half")]
    [InlineData("raw")]
    [InlineData("files aside")]
    [InlineData("files")]
    public async Task A_Restart_Puts_Back_A_Restore_That_Did_Not_Finish(string step)
    {
        var id = await DieAfter(step);

        var service = _h.NewService();
        await service.RecoverAsync(default);
        // InfluxDB is put right after the start, and Turn One stays closed until it is.
        _h.Gate.IsClosed.Should().Be(service.IsRawStuck);
        await service.RetryRawAsync(default);
        await service.CleanUpBucketsAsync(default);

        var job = service.Find(id)!;
        job.Problem.Should().StartWith("The server stopped during the restore.");
        job.State.Should().Be(RestoreStates.Failed);
        job.IsChanged.Should().BeFalse();
        job.IsClosed.Should().BeFalse();
        NothingChanged();
    }

    /// <summary>The database says it is finished, also when the job file didn't get that far or is gone.</summary>
    [Theory]
    [InlineData("committed", true)]
    [InlineData("committed in the database", true)]
    [InlineData("committed in the database", false)]
    public async Task A_Restart_After_The_Commit_Only_Removes_The_Old_Data(string step, bool hasJobFile)
    {
        var id = await DieAfter(step);
        if (!hasJobFile) File.Delete(Path.Combine(_h.Backups, "restore-job.json"));

        var service = _h.NewService();
        await service.RecoverAsync(default);
        await service.CleanUpBucketsAsync(default);

        if (hasJobFile)
        {
            service.Find(id)!.State.Should().Be(RestoreStates.Done);
            service.Find(id)!.MustSignIn.Should().BeTrue();
        }
        _h.Database.Old.Should().BeEmpty();
        _h.Gate.IsClosed.Should().BeFalse();
        _h.Database.Aside.Should().BeEmpty();
        _h.Database.Public.Keys.Should().Equal("public.Users");
        _h.Buckets.Contents.Keys.Should().BeEquivalentTo("telemetry", "extra", "kept");
        _h.UploadNames().Should().Equal("new.png");
    }

    [Theory]
    [InlineData("aside")]
    [InlineData("restored")]
    [InlineData("raw half")]
    [InlineData("raw")]
    [InlineData("files aside")]
    [InlineData("files")]
    public async Task A_Lost_Job_File_Still_Gets_Everything_Back(string step)
    {
        await DieAfter(step);
        File.Delete(Path.Combine(_h.Backups, "restore-job.json"));

        var service = _h.NewService();
        await service.RecoverAsync(default);
        await service.RetryRawAsync(default);
        await service.CleanUpBucketsAsync(default);

        // Without the file nobody knows that "extra" wasn't there before; the rest is as it was.
        _h.Buckets.Contents.Remove("extra");
        NothingChanged();
    }

    /// <summary>The old data of a finished restore must never come back over what was written since.</summary>
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Old_Data_That_Could_Not_Be_Removed_Never_Comes_Back(bool hasJobFile)
    {
        _h.Database.DropFails = new IOException("no");
        (await _h.RunAsync()).State.Should().Be(RestoreStates.Done);
        _h.Database.Old.Should().ContainSingle();
        _h.Database.Public["public.Users"] = 50;
        if (!hasJobFile) File.Delete(Path.Combine(_h.Backups, "restore-job.json"));

        await _h.NewService().RecoverAsync(default);
        _h.Database.Public["public.Users"].Should().Be(50);
        _h.UploadNames().Should().Equal("new.png");

        // Another one isn't started on top of it, and is when it can be removed.
        (await _h.RunAsync()).Problem.Should().Contain("earlier restore");
        _h.Database.Public["public.Users"].Should().Be(50);
        _h.Database.DropFails = null;
        (await _h.RunAsync()).State.Should().Be(RestoreStates.Done);
        _h.Database.Old.Should().BeEmpty();
    }

    [Fact]
    public async Task Files_Nobody_Knows_About_Are_Left_Alone()
    {
        var folder = Directory.CreateDirectory(Path.Combine(_h.Uploads, ".restore-12345678", "old")).FullName;
        File.WriteAllText(Path.Combine(folder, "older.png"), "older");

        await _h.NewService().RecoverAsync(default);

        File.Exists(Path.Combine(_h.Uploads, "old.png")).Should().BeTrue();
        File.Exists(Path.Combine(folder, "older.png")).Should().BeTrue();
        _h.Gate.IsClosed.Should().BeFalse();
    }

    [Fact]
    public async Task A_Commit_Whose_Answer_Is_Lost_Counts()
    {
        _h.Database.CommitAnswerIsLost = true;

        var job = await _h.RunAsync();

        job.State.Should().Be(RestoreStates.Done, job.Problem);
        _h.Database.Public.Keys.Should().Equal("public.Users");
        _h.Database.Old.Should().BeEmpty();
    }

    [Fact]
    public async Task A_Start_Waits_For_A_Server_That_Is_Still_Restoring()
    {
        await DieAfter("restored");
        _h.Database.HeldElsewhere = 5;

        await _h.NewService().RecoverAsync(default);

        _h.Database.HeldElsewhere.Should().BeLessThan(0);
        _h.Database.Held.Should().BeFalse();
        _h.Database.Aside.Should().BeEmpty();
    }

    /// <summary>What the job file said before the wait is no longer true after it.</summary>
    [Fact]
    public async Task A_Start_That_Waited_Sees_How_The_Other_Server_Ended()
    {
        var id = await DieAfter("raw");
        var record = _h.Store.Read()!;
        var second = _h.NewService();
        _h.Database.HeldElsewhere = 2;
        _h.Database.BeforeLettingGo = () =>
        {
            _h.Database.Aside.Clear();
            foreach (var name in _h.Buckets.Contents.Keys.Where(n => n.Contains("__")).ToList()) _h.Buckets.Contents.Remove(name);
            var other = new RestoreStore(_h.Backups);
            other.RejectTokensBefore(DateTime.UtcNow);
            record.Committed = true;
            record.Job.State = RestoreStates.Done;
            other.Save(record);
        };

        await second.RecoverAsync(default);
        await second.RetryRawAsync(default);
        await second.CleanUpBucketsAsync(default);

        second.Find(id)!.State.Should().Be(RestoreStates.Done);
        _h.Store.Read()!.Committed.Should().BeTrue();
        _h.Store.IsTokenTooOld(DateTime.UtcNow.AddMinutes(-1)).Should().BeTrue();
        _h.Buckets.Contents.Keys.Should().BeEquivalentTo("telemetry", "extra", "kept");
        _h.Database.Public.Should().ContainKey("public.Users");
        _h.Gate.IsClosed.Should().BeFalse();
    }

    [Fact]
    public async Task A_Start_Gives_Up_When_Another_Server_Never_Finishes()
    {
        await DieAfter("restored");
        _h.Database.HeldElsewhere = int.MaxValue;

        var recover = () => _h.NewService().RecoverAsync(default);

        await recover.Should().ThrowAsync<InvalidOperationException>();
        _h.Database.Aside.Should().ContainSingle();
    }

    [Fact]
    public async Task A_Restore_Does_Not_Run_While_Another_Server_Restores()
    {
        _h.Database.HeldElsewhere = 1;

        var job = await _h.RunAsync();

        job.State.Should().Be(RestoreStates.Failed);
        job.IsChanged.Should().BeFalse();
        NothingChanged();
    }

    /// <summary>Laps waiting to be worked out belong to rows that are still there.</summary>
    [Fact]
    public async Task Without_The_Database_Nothing_Of_The_Drivers_Is_Forgotten()
    {
        var generation = _h.Gate.Generation;

        (await _h.RunAsync(false, "influx", "uploads")).State.Should().Be(RestoreStates.Done);

        _h.Host.ForgotEverything.Should().BeFalse();
        _h.Gate.Generation.Should().Be(generation);
    }

    [Fact]
    public async Task A_Safety_Backup_Of_Data_That_Did_Not_Change_Is_Not_Kept()
    {
        _h.Host.UpgradeFails = new InvalidOperationException("boom");

        var failed = await _h.RunAsync(safetyBackup: true);

        failed.SafetyBackupId.Should().BeNull();
        _h.Source.Discarded.Should().Equal("20261223-140100-beef");

        _h.Host.UpgradeFails = null;
        (await _h.RunAsync(safetyBackup: true)).SafetyBackupId.Should().Be("20261223-140100-beef");
        _h.Source.Discarded.Should().ContainSingle();
    }

    [Fact]
    public async Task A_Database_That_Cannot_Be_Put_Back_At_Start_Stops_The_Start()
    {
        await _h.Database.MoveAsideAsync(new string('a', 32), default);
        _h.Database.MoveBackFails = new InvalidOperationException("no");

        var recover = () => _h.NewService().RecoverAsync(default);

        await recover.Should().ThrowAsync<InvalidOperationException>();
    }
}
