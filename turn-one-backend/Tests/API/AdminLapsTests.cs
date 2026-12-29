using System.Reflection;
using System.Security.Claims;
using System.Threading.Channels;
using API.Controllers;
using API.Services;
using Application.Telemetry;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure.Services;
using Infrastructure.Services.Laps;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Tests.Fixtures;

namespace Tests.API;

public class AdminLapsTests
{
    private static readonly Guid AdminId = Guid.NewGuid();

    private static AdminLapsController Controller(LapWorld world) => new(world.Service<AdminLapService>())
    {
        ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, AdminId.ToString()) }, "test")),
            },
        },
    };

    /// <summary>Two processed laps with their board rows, the second one slower.</summary>
    private static async Task<(LapWorld World, Guid Quick, Guid Slow)> TwoLapsAsync()
    {
        var world = new LapWorld();
        var first = LapWorld.Drive(1, 0);
        var second = LapWorld.Drive(2, 200, 0.85f);
        world.Record(first);
        world.Record(second);
        var quick = await world.ProcessAsync(1, first);
        var slow = await world.ProcessAsync(2, second);
        await world.Service<SimLeaderboardService>().OnLapProcessedAsync(quick);
        await world.Service<SimLeaderboardService>().OnLapProcessedAsync(slow);
        return (world, quick, slow);
    }

    private static async Task<T> ReadAsync<T>(LapWorld world, Func<global::Infrastructure.TurnOneDbContext, Task<T>> read)
    {
        await using var db = world.Db();
        return await read(db);
    }

    private static Task<int> BestAsync(LapWorld world) => ReadAsync(world, db => db.TelemetrySessions.Select(s => s.BestLapMs).SingleAsync());

    private static T Ok<T>(ActionResult<T> result) => (T)((ObjectResult)result.Result!).Value!;

    [Fact]
    public void Only_Admins_Get_In()
    {
        typeof(AdminLapsController).GetCustomAttribute<AuthorizeAttribute>()!.Roles.Should().Be("ADMIN");
        typeof(AdminLapsController).GetMethods().Should().NotContain(m => m.GetCustomAttribute<AllowAnonymousAttribute>() != null);
    }

    [Fact]
    public async Task List_Filters_Searches_And_Counts_Like_The_Summary()
    {
        var (world, quick, slow) = await TwoLapsAsync();
        await world.AddLapAsync(3, l => l.RecordedAt = DateTime.UtcNow.AddDays(-1));
        var service = world.Service<AdminLapService>();

        Task<AdminLapPageDto> List(string? problem = null, SimSource? sim = null, string? search = null, LapProcessingStatus? status = null, string sort = "newest", int page = 1, int size = 50) =>
            service.ListAsync(new LapListQuery(problem, sim, search, status, null, sort, page, size));

        var all = await List();
        all.Total.Should().Be(3);
        all.Items.Single(l => l.Id == quick).Should().BeEquivalentTo(new { Sim = "acc", Track = "Synth Ring", Kind = "Flying", Status = "processed", HasTelemetry = true, Corners = 8 });
        all.Items.Single(l => l.Id == quick).Problems.Should().BeEmpty();

        (await List(problem: "failed")).Items.Should().ContainSingle().Which.LapNumber.Should().Be(3);
        (await List(problem: "any")).Total.Should().Be(1);
        (await List(status: LapProcessingStatus.Processed)).Total.Should().Be(2);
        (await List(sim: SimSource.IRacing)).Total.Should().Be(0);
        (await List(search: "SYNTH")).Total.Should().Be(3);
        (await List(search: "TEST")).Total.Should().Be(3, "the driver's name counts");
        (await List(search: "%")).Total.Should().Be(0);
        (await List(search: "synth_ring")).Total.Should().Be(0);
        (await List(sort: "fastest", size: 1)).Items.Single().Id.Should().Be(quick);
        (await List(sort: "oldest", page: 2, size: 1)).Items.Should().ContainSingle();

        var summary = await service.SummaryAsync();
        summary.TotalLaps.Should().Be(3);
        summary.LapsWithProblems.Should().Be(1);
        summary.Problems.Select(p => p.Key).Should().Equal(LapProblems.Keys);
        summary.Problems.Single(p => p.Key == "failed").Count.Should().Be(1);
        summary.Problems.Single(p => p.Key == "speed").Count.Should().Be(0);
    }

    [Fact]
    public async Task Summary_Says_When_The_Archive_Does_Not_Answer()
    {
        var world = new LapWorld();
        world.Ticks.Down = true;

        var summary = Ok(await Controller(world).Summary(world.Ticks, default));

        summary.RawData.Should().Be(new RawDataStateDto(false, "InfluxDB didn't answer."));
        world.Ticks.PingedWith.Should().Be(TimeSpan.FromMilliseconds(1500), "the first ping also sets up the connection");
    }

    [Theory]
    [InlineData("nope", null, null, null)]
    [InlineData(null, "f2", null, null)]
    [InlineData(null, null, "3", null)]
    [InlineData(null, null, null, "slowest")]
    public async Task Unknown_Filter_Values_Are_Refused(string? problem, string? sim, string? status, string? sort)
    {
        var result = await Controller(new LapWorld()).List(problem, sim, null, status, null, sort);

        result.Result.Should().BeOfType<BadRequestObjectResult>();
    }

    [Theory]
    [InlineData(0, true, "Flying", 3)]
    [InlineData(3_600_001, false, "Flying", 3)]
    [InlineData(90_000, false, "Flying", 2)]
    [InlineData(90_000, false, "Sideways", 3)]
    [InlineData(90_000, false, "1", 3)]
    [InlineData(90_000, true, "InLap", 3)]
    [InlineData(30, true, "Flying", 3)]
    [InlineData(null, true, "Flying", 3)]
    public async Task An_Impossible_Edit_Is_Refused(int? time, bool valid, string kind, int sectors)
    {
        var (world, quick, _) = await TwoLapsAsync();

        var result = await Controller(world).Edit(quick,
            new AdminLapEditRequest { LapTimeMs = time, IsValid = valid, Kind = kind, SectorsMs = new int?[sectors] }, default);

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        (await world.LapAsync(1)).EditedAt.Should().BeNull();
    }

    [Fact]
    public async Task Edit_Rechecks_The_Board_And_The_Best_And_Undo_Brings_The_First_Values_Back()
    {
        var (world, quick, _) = await TwoLapsAsync();
        var original = await world.LapAsync(1);
        var slow = await world.LapAsync(2);
        var controller = Controller(world);

        await controller.Edit(quick, new AdminLapEditRequest { LapTimeMs = 100_000, IsValid = true, Kind = "Flying", SectorsMs = new int?[3] }, default);
        (await BestAsync(world)).Should().Be(slow.LapTimeMs, "the old time of the edited lap can't stay the best");
        var edited = Ok(await controller.Edit(quick, new AdminLapEditRequest { LapTimeMs = 101_000, IsValid = false, Kind = "InLap", SectorsMs = new int?[3] }, default));

        edited.Should().BeEquivalentTo(new { LapTimeMs = 101_000, IsValid = false, Kind = "InLap" });
        edited.Edit.Should().NotBeNull();
        edited.Board!.IsEligible.Should().BeFalse();

        var undone = Ok(await controller.UndoEdit(quick, default));

        undone.LapTimeMs.Should().Be(original.LapTimeMs);
        undone.SectorsMs.Should().Equal(original.SectorsMs);
        undone.Kind.Should().Be("Flying");
        undone.IsValid.Should().BeTrue();
        undone.Edit.Should().BeNull();
        (await BestAsync(world)).Should().Be(original.LapTimeMs);
        (await controller.UndoEdit(quick, default)).Result.Should().BeOfType<ConflictObjectResult>();
    }

    [Fact]
    public async Task Excluding_Can_Be_Undone()
    {
        var (world, quick, _) = await TwoLapsAsync();
        var controller = Controller(world);

        var excluded = Ok(await controller.SetExcluded(quick, new LapExcludedRequest { IsExcluded = true }, default));
        excluded.IsExcluded.Should().BeTrue();
        excluded.Board!.IsEligible.Should().BeFalse();

        var back = Ok(await controller.SetExcluded(quick, new LapExcludedRequest { IsExcluded = false }, default));
        back.IsExcluded.Should().BeFalse();
        back.Board!.Reasons.Should().NotContain("excluded_by_admin");
    }

    [Fact]
    public async Task Delete_Removes_The_Lap_And_Its_Rows_And_Works_Out_The_Session_Again()
    {
        var (world, quick, _) = await TwoLapsAsync();
        var slowLap = await world.LapAsync(2);
        await using (var db = world.Db())
        {
            db.LapUploads.Add(new LapUpload { Id = Guid.NewGuid(), UserId = world.UserId, SessionId = world.SessionId, LapNumber = 2, IdempotencyKey = "k", ContentHash = "h", ReceivedAt = DateTime.UtcNow.AddHours(-1) });
            await db.SaveChangesAsync();
        }

        (await Controller(world).Delete(slowLap.Id, default)).Should().BeOfType<NoContentResult>();

        await using var after = world.Db();
        (await after.TelemetryLaps.Select(l => l.Id).SingleAsync()).Should().Be(quick);
        (await after.LapTelemetries.CountAsync()).Should().Be(1);
        (await after.LapCorners.CountAsync()).Should().Be(8);
        (await after.LapValidations.CountAsync()).Should().Be(1);
        (await after.TelemetrySessions.SingleAsync()).LapCount.Should().Be(1);
        (await after.LapUploads.CountAsync()).Should().Be(1);
        (await world.Service<AdminLapService>().LostUploadsAsync()).Total.Should().Be(0);

        await Controller(world).Delete(quick, default);
        (await BestAsync(world)).Should().Be(0);
    }

    [Fact]
    public async Task A_Best_Reported_By_Link_For_A_Missing_Lap_Is_Kept()
    {
        var (world, _, _) = await TwoLapsAsync();
        var quickTime = (await world.LapAsync(1)).LapTimeMs!.Value;
        await using (var db = world.Db())
        {
            (await db.TelemetrySessions.SingleAsync()).BestLapMs = quickTime - 500;
            await db.SaveChangesAsync();
        }

        await world.Service<SessionAggregates>().RecomputeAsync(world.SessionId);

        (await BestAsync(world)).Should().Be(quickTime - 500);
    }

    [Fact]
    public async Task Lost_Uploads_Are_The_Refused_And_The_Ones_That_Never_Became_A_Lap()
    {
        var (world, _, _) = await TwoLapsAsync();
        LapUpload Upload(int lap, int minutesAgo, string status = "queued") => new()
        {
            Id = Guid.NewGuid(), UserId = world.UserId, SessionId = world.SessionId, LapNumber = lap, Status = status,
            IdempotencyKey = Guid.NewGuid().ToString(), ContentHash = "h", ReceivedAt = DateTime.UtcNow.AddMinutes(-minutesAgo),
        };
        await using (var db = world.Db())
        {
            db.LapUploads.AddRange(Upload(1, 60), Upload(7, 60), Upload(8, 1), Upload(2, 30, "rejected"));
            await db.SaveChangesAsync();
        }

        var lost = await world.Service<AdminLapService>().LostUploadsAsync();

        lost.Items.Select(i => i.LapNumber).Should().Equal(2, 7);
        lost.Items[0].Driver!.Username.Should().Be("tester");
    }

    // ── Repair ────────────────────────────────────────────────────────────────

    private static async Task<LapRepairJobDto> RepairAsync(LapWorld world, LapRepairRequestDto request)
    {
        var store = world.Service<LapRepairJobStore>();
        var queue = world.Service<Channel<LapRepairWork>>();
        var response = await Controller(world).Repair(request, store, queue, default);
        var job = (LapRepairJobDto)response.Result.Should().BeOfType<AcceptedResult>().Subject.Value!;
        queue.Reader.TryRead(out var work).Should().BeTrue();
        await world.Service<LapRepairRunner>().RunAsync(work!);
        return store.Get(job.Id)!;
    }

    [Fact]
    public async Task Repair_Says_What_Happened_To_Each_Lap()
    {
        var (world, quick, _) = await TwoLapsAsync();
        world.Record(LapWorld.Drive(3, 400));
        var rebuildable = await world.AddLapAsync(3);
        var gone = await world.AddLapAsync(9);

        var job = await RepairAsync(world, new LapRepairRequestDto { LapIds = new[] { quick, rebuildable.Id, gone.Id } });

        job.State.Should().Be("done");
        job.Total.Should().Be(3);
        job.Done.Should().Be(3);
        job.Results.Single(r => r.LapId == rebuildable.Id).Should().BeEquivalentTo(new { Outcome = "fixed", Note = "Rebuilt from raw data.", Driver = "tester", Track = "Synth Ring", LapNumber = 3 });
        job.Results.Single(r => r.LapId == gone.Id).Should().BeEquivalentTo(new { Outcome = "unchanged", Note = "There is no raw data left for this lap." });
        job.Results.Single(r => r.LapId == gone.Id).ProblemsLeft.Should().Equal("failed");
        job.Results.Single(r => r.LapId == quick).Should().BeEquivalentTo(new { Outcome = "unchanged", Note = "Checked again for the leaderboards." });
        (job.Fixed, job.Unchanged, job.Improved, job.Failed).Should().Be((1, 2, 0, 0));
    }

    [Fact]
    public async Task Repair_By_Problem_Still_Fixes_The_Boards_When_The_Archive_Is_Down()
    {
        var (world, quick, _) = await TwoLapsAsync();
        var failed = await world.AddLapAsync(3);
        await using (var db = world.Db())
        {
            db.LapValidations.RemoveRange(db.LapValidations.Where(v => v.LapId == quick));
            await db.SaveChangesAsync();
        }
        world.Ticks.Down = true;

        var job = await RepairAsync(world, new LapRepairRequestDto { Problem = "any" });

        job.Total.Should().Be(2);
        job.Results.Single(r => r.LapId == quick).Outcome.Should().Be("fixed");
        job.Results.Single(r => r.LapId == failed.Id).Should().BeEquivalentTo(new { Outcome = "unchanged", Note = "InfluxDB didn't answer, so nothing was changed." });
    }

    [Fact]
    public async Task A_Second_Repair_Is_Refused_While_One_Waits()
    {
        var world = new LapWorld();
        var store = world.Service<LapRepairJobStore>();
        var queue = world.Service<Channel<LapRepairWork>>();
        var controller = Controller(world);
        var request = new LapRepairRequestDto { Problem = "any" };

        (await controller.Repair(request, store, queue, default)).Result.Should().BeOfType<AcceptedResult>();
        (await controller.Repair(request, store, queue, default)).Result.Should().BeOfType<ConflictObjectResult>();
        controller.LatestRepair(store).Result.Should().BeOfType<OkObjectResult>();
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("any", 1)]
    [InlineData("nope", null)]
    [InlineData(null, 0)]
    [InlineData(null, 501)]
    public async Task A_Repair_Needs_Exactly_One_Sensible_Choice(string? problem, int? ids)
    {
        var world = new LapWorld();
        var store = world.Service<LapRepairJobStore>();
        var request = new LapRepairRequestDto { Problem = problem, LapIds = ids == null ? null : Enumerable.Range(0, ids.Value).Select(_ => Guid.NewGuid()).ToArray() };

        var result = await Controller(world).Repair(request, store, world.Service<Channel<LapRepairWork>>(), default);

        result.Result.Should().BeOfType<BadRequestObjectResult>();
        Controller(world).LatestRepair(store).Result.Should().BeOfType<NoContentResult>();
    }

    [Fact]
    public async Task A_Lap_Without_Raw_Data_Stops_Counting_As_Old_Once_A_Repair_Has_Looked()
    {
        var (world, quick, _) = await TwoLapsAsync();
        await using (var db = world.Db())
        {
            (await db.TelemetryLaps.SingleAsync(l => l.Id == quick)).ProcessorVersion = 1;
            await db.SaveChangesAsync();
        }
        world.Ticks.Clear();
        (await world.Service<AdminLapService>().GetAsync(quick))!.Problems.Should().Equal("old_version");

        var job = await RepairAsync(world, new LapRepairRequestDto { Problem = "old_version" });

        job.Results.Single().Should().BeEquivalentTo(new { Outcome = "unchanged", Note = "There is no raw data left for this lap." });
        var lap = (await world.Service<AdminLapService>().GetAsync(quick))!;
        lap.Problems.Should().BeEmpty();
        lap.ProcessorVersion.Should().Be(1);
        lap.Error.Should().BeNull("the driver sees this field, and nothing is wrong with the lap");
        (await world.LapAsync(1)).NoRawDataAt.Should().NotBeNull();

        world.Record(LapWorld.Drive(1, 0));
        await RepairAsync(world, new LapRepairRequestDto { LapIds = new[] { quick }, Rebuild = true });

        (await world.LapAsync(1)).NoRawDataAt.Should().BeNull();
    }

    [Theory]
    [InlineData("board", "board", "unchanged")]
    [InlineData("session_best", "session_best", "unchanged")]
    [InlineData("board,session_best", "session_best", "improved")]
    [InlineData("board", "", "fixed")]
    [InlineData("", "", "unchanged")]
    public void A_Check_That_Changes_Nothing_Is_Unchanged(string before, string left, string outcome) =>
        LapRepairRunner.OutcomeOf(before.Split(',', StringSplitOptions.RemoveEmptyEntries), left.Split(',', StringSplitOptions.RemoveEmptyEntries),
            rebuilt: false, failed: false).Should().Be(outcome);

    [Fact]
    public async Task An_Impossible_Lap_Drops_Off_The_Board_When_It_Is_Checked_Again()
    {
        var (world, quick, slow) = await TwoLapsAsync();
        await using (var db = world.Db())
        {
            var lap = await db.TelemetryLaps.SingleAsync(l => l.Id == quick);
            (lap.LapTimeMs, lap.Sector1Ms, lap.Sector2Ms, lap.Sector3Ms) = (55, null, null, null);
            await db.SaveChangesAsync();
        }

        await world.Service<SimLeaderboardService>().OnLapProcessedAsync(quick);

        await using var after = world.Db();
        var row = await after.LapValidations.SingleAsync(v => v.LapId == quick);
        row.Eligible.Should().BeFalse();
        row.Reasons.Should().Be("time_implausible");
    }

    [Fact]
    public async Task At_Start_Ranked_Rows_Of_An_Older_Validator_Are_Checked_Again()
    {
        var (world, quick, slow) = await TwoLapsAsync();
        var refused = await world.AddLapAsync(3);
        await using (var db = world.Db())
        {
            (await db.TelemetryLaps.SingleAsync(l => l.Id == quick)).LapTimeMs = 55;
            foreach (var row in await db.LapValidations.ToListAsync()) row.ValidatorVersion = 1;
            db.LapValidations.Add(new LapValidation { Id = Guid.NewGuid(), LapId = refused.Id, UserId = world.UserId, ValidatorVersion = 1, Reasons = "not_processed" });
            await db.SaveChangesAsync();
        }

        var worker = new LeaderboardRecheckWorker(world.Services.GetRequiredService<IServiceScopeFactory>(), NullLogger<LeaderboardRecheckWorker>.Instance, new global::Infrastructure.Services.Restore.MaintenanceGate());
        await worker.StartAsync(default);
        await worker.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(30));

        await using var after = world.Db();
        var rows = await after.LapValidations.ToDictionaryAsync(v => v.LapId);
        rows[quick].Eligible.Should().BeFalse();
        rows[slow].Eligible.Should().BeTrue();
        rows[slow].ValidatorVersion.Should().Be(LapValidator.Version);
        rows[refused.Id].ValidatorVersion.Should().Be(1, "a row that doesn't rank can wait for a repair");
    }

    [Fact]
    public async Task Link_Is_Told_A_Deleted_Upload_Is_Deleted()
    {
        var (world, _, slow) = await TwoLapsAsync();
        await using (var db = world.Db())
        {
            db.LapUploads.Add(new LapUpload { Id = Guid.NewGuid(), UserId = world.UserId, SessionId = world.SessionId, LapNumber = 2, IdempotencyKey = "k", ContentHash = "h" });
            await db.SaveChangesAsync();
        }
        await Controller(world).Delete(slow, default);

        using var reading = world.Db();
        var uploads = new LapUploadService(reading, new TelemetrySessionService(reading), null!, NullLogger<LapUploadService>.Instance);
        var status = await uploads.GetStatusAsync(world.UserId, world.SessionId);

        status!.Single(s => s.LapNumber == 2).Status.Should().Be("deleted");
    }
}
