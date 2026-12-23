using Application.Interfaces;
using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Tests.Fixtures;

namespace Tests.API;

/// <summary>What happens to a lap at the timing line, and when the game is closed around it.</summary>
public class LapsAroundTheLineTests
{
    private const float Length = LapWorld.TrackLength;

    private static void ShouldBeWhole(LapJob job, int lap)
    {
        job.LapNumber.Should().Be(lap);
        job.Ticks[0].LapDistM.Should().BeLessThan(10);
        job.Ticks[^1].LapDistM.Should().BeGreaterThan(Length - 15);
        job.Ticks.Zip(job.Ticks.Skip(1)).Should().OnlyContain(p => p.Second.LapDistM >= p.First.LapDistM);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(3)]
    public async Task Every_Lap_Is_Whole_Where_The_Spline_Begins_Past_The_Line(int lateTicks)
    {
        var stint = new AccStint();
        await stint.StartAsync();
        for (var lap = 1; lap <= 4; lap++) await stint.DriveAsync(lap, 1 - lap * 0.02f, lap > 1 ? lateTicks : 0);

        var jobs = await stint.ProcessAsync();

        jobs.Should().HaveCount(3);
        for (var i = 0; i < 3; i++) ShouldBeWhole(jobs[i], i + 1);
        await using var db = stint.World.Db();
        (await db.TelemetryLaps.ToListAsync()).Should().OnlyContain(l => l.Kind == LapKind.Flying && l.IsValid);
    }

    [Fact]
    public async Task The_Live_Page_Gets_The_Distance_From_The_Line_And_The_Archive_What_The_Sim_Said()
    {
        var stint = new AccStint();
        await stint.StartAsync();
        await stint.DriveAsync(1);
        stint.Watched.Clear();
        while (stint.Archive.Reader.TryRead(out _)) { }

        await stint.DriveAsync(2, lateTicks: 1, until: 0.5f);

        stint.Watched[0].Should().BeLessThan(10);
        stint.Watched.Should().BeInAscendingOrder();
        stint.Archive.Reader.TryRead(out var first).Should().BeTrue();
        first!.Record.Payload.GetProperty("lapDistM").GetSingle().Should().BeApproximately(Length - AccStint.LineToSplineM, 1);
    }

    [Fact]
    public async Task An_Out_Lap_Is_Not_Taken_For_A_Lap_When_The_Clock_Restarts_And_The_Counter_Does_Not()
    {
        var stint = new AccStint();
        await stint.StartAsync();
        await stint.DriveAsync(1, 0.8f);
        await stint.DriveAsync(1);
        await stint.DriveAsync(2, until: 0.1f);

        var jobs = await stint.ProcessAsync();

        jobs.Should().ContainSingle();
        ShouldBeWhole(jobs[0], 1);
        jobs[0].Ticks.Should().HaveCount(AccStint.Lap(1).Count);
    }

    // ── The game is closed ──────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Closed_Right_After_The_Line_The_Lap_Just_Finished_Counts(bool counterMoved)
    {
        var stint = new AccStint();
        await stint.StartAsync();
        await stint.DriveAsync(1);
        await stint.DriveAsync(2, 0.98f);
        var next = AccStint.Lap(3).Take(6).ToList();
        if (!counterMoved) foreach (var t in next) t.V[TickLayout.Lap] = 2;
        await stint.SendTicksAsync(next);
        await stint.LapCompleteAsync(2, 77_000);
        await stint.EndAsync(2);

        var jobs = await stint.ProcessAsync();

        jobs.Should().HaveCount(2);
        ShouldBeWhole(jobs[1], 2);
        var lap = await stint.World.LapAsync(2);
        (lap.Kind, lap.IsValid, lap.LapTimeMs).Should().Be((LapKind.Flying, true, 77_000));
    }

    [Theory]
    [InlineData(0.92f)]
    [InlineData(0.98f)]
    [InlineData(0.995f)]
    public async Task Closed_Before_The_Line_The_Lap_Has_No_Time_And_Never_Counts(float until)
    {
        var stint = new AccStint();
        await stint.StartAsync();
        await stint.DriveAsync(1);
        await stint.DriveAsync(2, until: until);
        await stint.EndAsync(1);

        await stint.ProcessAsync();

        var lap = await stint.World.LapAsync(2);
        (lap.Kind, lap.IsValid, lap.LapTimeMs).Should().Be((LapKind.Partial, false, null));
        var board = await stint.World.Service<SimLeaderboardService>().OnLapProcessedAsync(lap.Id);
        board!.Eligible.Should().BeFalse();
        await using var db = stint.World.Db();
        (await db.TelemetrySessions.SingleAsync()).BestLapMs.Should().Be((await stint.World.LapAsync(1)).LapTimeMs);
    }

    [Fact]
    public async Task Closed_Early_In_A_Lap_Nothing_Is_Kept_Of_It()
    {
        var stint = new AccStint();
        await stint.StartAsync();
        await stint.DriveAsync(1);
        await stint.DriveAsync(2, until: 0.3f);
        await stint.EndAsync(1);

        (await stint.ProcessAsync()).Should().ContainSingle().Which.LapNumber.Should().Be(1);
    }

    [Fact]
    public async Task A_Session_The_Game_Opened_While_Loading_Is_Not_Kept()
    {
        var world = new LapWorld();
        var loading = Guid.NewGuid();
        await using (var db = world.Db())
        {
            db.TelemetrySessions.Add(new TelemetrySession { Id = loading, UserId = world.UserId, CarModel = "", Track = "", DriverName = "", SessionType = "practice" });
            await db.SaveChangesAsync();
        }

        await world.Service<ITelemetrySessionService>().EndSessionAsync(loading, DateTime.UtcNow, 0, 0);
        await world.Service<ITelemetrySessionService>().EndSessionAsync(world.SessionId, DateTime.UtcNow, 0, 0);

        await using var after = world.Db();
        (await after.TelemetrySessions.SingleAsync()).Id.Should().Be(world.SessionId);
    }

    // ── A piece of a lap ────────────────────────────────────────────────────────────────

    [Theory]
    [InlineData(Length)]
    [InlineData(0f)]
    public async Task A_Full_Lap_Time_With_Two_Seconds_Of_Samples_Is_Not_A_Lap(float trackLengthM)
    {
        var world = new LapWorld();
        await using (var db = world.Db())
        {
            (await db.TelemetrySessions.SingleAsync()).TrackLengthM = trackLengthM;
            await db.SaveChangesAsync();
        }

        await world.Service<ILapProcessor>().ProcessAsync(new LapJob
        {
            Track = new() { SessionId = world.SessionId, UserId = world.UserId, Source = SimSource.IRacing, TrackId = "new-track", TrackLengthM = trackLengthM },
            LapNumber = 3, Ticks = LapWorld.Drive(3, 0).Take(40).ToList(), Complete = new LapCompleteInfo { Lap = 3, LapTimeMs = 131_622, Valid = true },
        });

        var lap = await world.LapAsync(3);
        (lap.Kind, lap.IsValid).Should().Be((LapKind.Partial, false));
    }

    // ── Laps already on the server ──────────────────────────────────────────────────────

    [Fact]
    public async Task A_Lap_Kept_As_A_Piece_Is_Rebuilt_Whole_From_The_Raw_Archive()
    {
        var stint = new AccStint();
        var at = 0L;
        foreach (var number in new[] { 1, 2, 3 })
        {
            var ticks = AccStint.Lap(number);
            if (number > 1) ticks[0].V[TickLayout.Lap] = number - 1;
            stint.World.Record(ticks.Select(t => new TickV2(t.T + at, t.V)));
            at += ticks[^1].T - ticks[0].T + 50;
        }
        await stint.World.AddLapAsync(2, l =>
        {
            l.ProcessingStatus = LapProcessingStatus.Processed;
            l.Kind = LapKind.Partial;
            l.LapTimeMs = 77_000;
        });

        await stint.World.ReprocessAsync();

        var lap = await stint.World.LapAsync(2);
        (lap.Kind, lap.IsValid, lap.LapTimeMs).Should().Be((LapKind.Flying, true, 77_000));
        lap.LapDistanceM.Should().BeGreaterThan(Length - 15);
        lap.Corners.Should().HaveCount(8);
    }

    [Fact]
    public async Task Corners_Learned_From_The_Start_Of_The_Spline_Are_Learned_Again_From_The_Line()
    {
        var stint = new AccStint();
        await using (var db = stint.World.Db())
        {
            db.TrackProfiles.Add(new TrackProfile
            {
                Id = Guid.NewGuid(), Source = SimSource.Acc, TrackId = "synth", DisplayName = "Synth Ring", LengthM = Length, LapSampleCount = 1,
                ReferenceCorners = TrackProfileBuilder.SerializeReference(SyntheticLap.EightCorners.Select((c, i) => new ReferenceCorner
                {
                    Index = i, EntryM = c.ApexM - AccStint.LineToSplineM - 60, ApexM = c.ApexM - AccStint.LineToSplineM, ExitM = c.ApexM - AccStint.LineToSplineM + 60, Direction = c.Direction
                })),
            });
            await db.SaveChangesAsync();
        }
        await stint.StartAsync();
        await stint.DriveAsync(1);
        await stint.DriveAsync(2, until: 0.1f);

        await stint.ProcessAsync();

        await using var after = stint.World.Db();
        var reference = TrackProfileBuilder.ParseReference((await after.TrackProfiles.SingleAsync()).ReferenceCorners);
        reference.Select(r => r.ApexM).Zip(SyntheticLap.EightCorners).Should().OnlyContain(p => MathF.Abs(p.First - p.Second.ApexM) < 25);
        (await stint.World.LapAsync(1)).Corners.Should().OnlyContain(c => c.RefCornerIndex != null);
    }

    // ── The line itself ─────────────────────────────────────────────────────────────────

    private static TickV2 Tick(float clock, float dist, float speed = 200, float pit = 0)
    {
        var t = TickV2.Empty(0);
        (t.V[TickLayout.LapTimeMs], t.V[TickLayout.LapDistM], t.V[TickLayout.Speed], t.V[TickLayout.Pit]) = (clock, dist, speed, pit);
        return t;
    }

    [Theory]
    [InlineData(SimSource.Acc, 132_000, 5_767, 200, 0, -124)]
    [InlineData(SimSource.Acc, 132_000, 120, 200, 0, 119)]
    [InlineData(SimSource.Acc, 132_000, 5_889, 200, 0, 0)] // the same place, give or take a tick
    [InlineData(SimSource.Acc, 132_000, 2_900, 200, 0, 0)] // no line is there
    [InlineData(SimSource.Acc, 8_000, 5_767, 200, 0, 0)] // the clock restarted, but not after a lap
    [InlineData(SimSource.Acc, 132_000, 5_767, 0, 0, 0)] // put back on the grid
    [InlineData(SimSource.Acc, 132_000, 5_767, 200, 1, 0)] // through the pit lane
    [InlineData(SimSource.IRacing, 132_000, 5_767, 200, 0, 0)] // measures from the line itself
    public void The_Line_Is_Only_Moved_On_Good_Evidence(SimSource source, float before, float dist, float speed, float pit, float expected)
    {
        var line = new LapLine(source);
        line.Correct(Tick(before, 5_760), 5_891);
        line.Correct(Tick(10, dist, speed, pit), 5_891);
        line.OffsetM.Should().BeApproximately(expected, 1.1f);
    }
}
