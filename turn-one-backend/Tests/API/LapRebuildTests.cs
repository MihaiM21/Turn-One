using System.Security.Claims;
using API.Controllers;
using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Tests.Fixtures;

namespace Tests.API;

/// <summary>Rebuilding laps from the raw archive.</summary>
public class LapRebuildTests
{
    [Fact]
    public async Task A_Lap_Is_Rebuilt_From_Its_Own_Ticks_When_The_Recording_Does_Not_Start_At_Lap_One()
    {
        var world = new LapWorld();
        world.Record(LapWorld.Drive(2, 0, 1f));
        world.Record(LapWorld.Drive(3, 200, 0.85f));
        await world.AddLapAsync(2);
        await world.AddLapAsync(3);

        await world.ReprocessAsync();

        var two = await world.LapAsync(2);
        var three = await world.LapAsync(3);
        two.LapTimeMs.Should().NotBeNull();
        three.LapTimeMs.Should().NotBeNull();
        two.LapTimeMs.Should().BeLessThan(three.LapTimeMs!.Value, "lap 2 was the quicker one");
    }

    [Fact]
    public async Task Ticks_Of_Other_Laps_In_The_Same_Time_Range_Are_Left_Out()
    {
        var world = new LapWorld();
        var first = LapWorld.Drive(1, 0);
        // Lap 2 is started, flashed back into lap 1, then driven again: the time range of lap 2 covers lap 1 ticks.
        world.Record(first);
        world.Record(LapWorld.Drive(2, 100).Take(300));
        world.Record(LapWorld.Drive(1, 130).Skip(600));
        var again = LapWorld.Drive(2, 300, 0.9f);
        world.Record(again);
        world.Record(LapWorld.Drive(3, 500).Take(40));
        await world.AddLapAsync(2);

        await world.ReprocessAsync();

        var lap = await world.LapAsync(2);
        lap.Kind.Should().Be(LapKind.Flying);
        lap.ProcessingStatus.Should().Be(LapProcessingStatus.Processed);
        ((double)lap.LapTimeMs!.Value).Should().BeApproximately(again[^1].LapTimeMs, 100);
    }

    [Fact]
    public async Task The_Archive_Not_Answering_Reaches_The_Caller()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["InfluxDB:Url"] = "http://127.0.0.1:9" }).Build();
        using var repo = new InfluxTickRepository(config, NullLogger<InfluxTickRepository>.Instance);

        await FluentActions.Awaiting(() => repo.GetV2LapBoundsAsync(Guid.NewGuid())).Should().ThrowAsync<Exception>();
        await FluentActions.Awaiting(() => repo.GetLapTicksRawAsync(Guid.NewGuid(), DateTime.UtcNow.AddHours(-1), DateTime.UtcNow)).Should().ThrowAsync<Exception>();
    }

    [Fact]
    public async Task A_Lap_Without_Raw_Data_Says_So()
    {
        var world = new LapWorld();
        await world.AddLapAsync(4);

        var status = await world.ReprocessAsync();

        status.LapsFailed.Should().Be(1);
        status.LastError.Should().Be("There is no raw data left for this lap.");
    }

    [Fact]
    public async Task A_Rebuild_Updates_The_Leaderboard_And_Takes_Back_A_Best_That_Turned_Out_Invalid()
    {
        var world = new LapWorld();
        var bad = LapWorld.Drive(1, 0, 1.1f);
        foreach (var t in bad) t.V[TickLayout.Valid] = 0f;
        world.Record(bad);
        world.Record(LapWorld.Drive(2, 200, 0.9f));
        await world.AddLapAsync(1, l => l.LapTimeMs = (int)bad[^1].LapTimeMs);
        await world.AddLapAsync(2);
        await using (var db = world.Db())
        {
            var s = await db.TelemetrySessions.SingleAsync();
            s.BestLapMs = (int)bad[^1].LapTimeMs;
            s.LapCount = 2;
            await db.SaveChangesAsync();
        }

        await world.ReprocessAsync();

        var good = await world.LapAsync(2);
        await using var after = world.Db();
        (await after.TelemetrySessions.SingleAsync()).BestLapMs.Should().Be(good.LapTimeMs);
        (await after.LapValidations.CountAsync()).Should().Be(2);
    }

    [Fact]
    public async Task A_Good_Lap_Is_Kept_When_Part_Of_Its_Raw_Data_Expired()
    {
        var world = new LapWorld();
        var full = LapWorld.Drive(1, 0);
        await world.ProcessAsync(1, full);
        var before = await world.LapAsync(1);
        world.Record(full.Skip(full.Count / 2));

        var status = await world.ReprocessAsync();

        var after = await world.LapAsync(1);
        after.ProcessingStatus.Should().Be(LapProcessingStatus.Processed);
        after.LapDistanceM.Should().Be(before.LapDistanceM);
        after.Telemetry!.SampleCount.Should().Be(before.Telemetry!.SampleCount);
        status.LastError.Should().Be("The raw data is no longer complete, so the lap was kept as it was.");
    }

    [Fact]
    public async Task Redoing_One_Lap_Leaves_The_Others_Alone()
    {
        var world = new LapWorld();
        world.Record(LapWorld.Drive(1, 0));
        world.Record(LapWorld.Drive(2, 200));
        await world.AddLapAsync(1);
        await world.AddLapAsync(2);

        await world.ReprocessAsync(service =>
        {
            var controller = new LapTelemetryController(null!, service, world.Db())
            {
                ControllerContext = new ControllerContext
                {
                    HttpContext = new DefaultHttpContext
                    {
                        User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, world.UserId.ToString()) }, "test")),
                    },
                },
            };
            controller.ReprocessLap(world.SessionId, 2).GetAwaiter().GetResult();
        });

        (await world.LapAsync(1)).ProcessingStatus.Should().Be(LapProcessingStatus.Failed);
        (await world.LapAsync(2)).ProcessingStatus.Should().Be(LapProcessingStatus.Processed);
    }

    [Fact]
    public async Task Nothing_Changes_While_The_Archive_Is_Down()
    {
        var world = new LapWorld();
        await world.AddLapAsync(1, l => l.LapTimeMs = 90_000);
        world.Ticks.Down = true;

        var status = await world.ReprocessAsync();

        status.LastError.Should().Be("InfluxDB didn't answer, so nothing was changed.");
        var lap = await world.LapAsync(1);
        lap.ProcessingStatus.Should().Be(LapProcessingStatus.Failed);
        lap.LapTimeMs.Should().Be(90_000);
        lap.ProcessorVersion.Should().BeNull();
    }

    [Fact]
    public async Task A_Failed_Second_Attempt_Leaves_A_Processed_Lap_Alone()
    {
        var world = new LapWorld();
        var ticks = LapWorld.Drive(1, 0);
        await world.ProcessAsync(1, ticks);
        using var db = world.Db();
        var processor = new LapProcessor(db, NullLogger<LapProcessor>.Instance);

        // No ticks list at all makes the pipeline throw.
        var result = await processor.ProcessAsync(new global::Application.Interfaces.LapJob
        {
            Track = new global::Application.Interfaces.LapTrackContext { SessionId = world.SessionId, UserId = world.UserId, Source = SimSource.Acc },
            LapNumber = 1,
            Ticks = null!,
        });

        result.Status.Should().Be(LapProcessingStatus.Failed);
        var lap = await world.LapAsync(1);
        lap.ProcessingStatus.Should().Be(LapProcessingStatus.Processed);
        lap.ProcessingError.Should().BeNull();
    }

    [Fact]
    public async Task A_Rebuild_Keeps_What_An_Admin_Changed()
    {
        var world = new LapWorld();
        var ticks = LapWorld.Drive(1, 0);
        world.Record(ticks);
        await world.ProcessAsync(1, ticks);
        await using (var db = world.Db())
        {
            var lap = await db.TelemetryLaps.SingleAsync();
            (lap.LapTimeMs, lap.Sector1Ms, lap.Sector2Ms, lap.Sector3Ms) = (99_000, 33_000, 33_000, 33_000);
            (lap.IsValid, lap.Kind, lap.EditedAt, lap.MaxSpeedKmh) = (false, LapKind.InLap, DateTime.UtcNow, 0);
            await db.SaveChangesAsync();
        }

        await world.ReprocessAsync();

        var after = await world.LapAsync(1);
        after.LapTimeMs.Should().Be(99_000);
        after.SectorsMs.Should().Equal(33_000, 33_000, 33_000);
        after.IsValid.Should().BeFalse();
        after.Kind.Should().Be(LapKind.InLap);
        after.MaxSpeedKmh.Should().BeGreaterThan(200, "everything else is measured again");
    }

    [Fact]
    public async Task A_Rebuild_Does_Not_Overrule_A_Sim_That_Rejected_The_Lap()
    {
        var world = new LapWorld();
        var ticks = LapWorld.Drive(1, 0);
        world.Record(ticks);
        await world.ProcessAsync(1, ticks);
        await using (var db = world.Db())
        {
            (await db.TelemetryLaps.SingleAsync()).IsValid = false;
            await db.SaveChangesAsync();
        }

        await world.ReprocessAsync();

        (await world.LapAsync(1)).IsValid.Should().BeFalse();
    }

    [Fact]
    public void The_Buffer_Limits_Are_The_Live_Ones()
    {
        global::Infrastructure.Services.Laps.LapRebuilder.MaxLapTicks.Should().Be(global::API.Services.LapBuffer.MaxTicks);
        global::Infrastructure.Services.Laps.LapRebuilder.MaxLapSeconds.Should().Be(global::API.Services.LapBuffer.MaxSpanSeconds);
    }

    /// <summary>A lap that stopped short of the line, processed by an older version.</summary>
    private static async Task<(LapWorld World, List<TickV2> Ticks)> OldPartialLapAsync()
    {
        var world = new LapWorld();
        var full = LapWorld.Drive(1, 0);
        var ticks = full.Take(full.Count * 7 / 10).ToList();
        await world.ProcessAsync(1, ticks);
        await using var db = world.Db();
        (await db.TelemetryLaps.SingleAsync()).ProcessorVersion = 1;
        await db.SaveChangesAsync();
        return (world, ticks);
    }

    [Fact]
    public async Task A_Lap_That_Was_Already_Partial_Is_Refreshed()
    {
        var (world, ticks) = await OldPartialLapAsync();
        world.Record(ticks);

        var status = await world.ReprocessAsync();

        status.LapsProcessed.Should().Be(1);
        var lap = await world.LapAsync(1);
        lap.Kind.Should().Be(LapKind.Partial);
        lap.ProcessorVersion.Should().Be(LapProcessor.Version);
    }

    [Fact]
    public async Task A_Partial_Lap_Is_Kept_When_Less_Of_It_Is_Left()
    {
        var (world, ticks) = await OldPartialLapAsync();
        world.Record(ticks.Skip(ticks.Count / 2));

        await world.ReprocessAsync();

        (await world.LapAsync(1)).ProcessorVersion.Should().Be(1);
    }

    /// <summary>A lap as version 1 stored it when Link joined near the end of it: flying, valid, full length.</summary>
    private static async Task<(LapWorld World, List<TickV2> Ticks)> LapThatStartedLateAsync()
    {
        var world = new LapWorld();
        var full = LapWorld.Drive(1, 0);
        await world.ProcessAsync(1, full);
        var ticks = full.Where(t => t.LapDistM >= 3760f).ToList();

        var samples = LapResampler.Resample(new NormalizedLap
        {
            Ticks = ticks, DistanceM = ticks.Select(t => t.LapDistM).ToArray(), Kind = LapKind.Flying,
            DistanceSource = DistanceSource.LapDistance, Coverage = 1, Gaps = 0,
        });
        var (data, index, _) = LapChannelCodec.Encode(samples, new LapContainerMeta { Coverage = 1 });
        await using var db = world.Db();
        var lap = await db.TelemetryLaps.Include(l => l.Telemetry).SingleAsync();
        (lap.Telemetry!.Data, lap.Telemetry.ChannelIndex, lap.Telemetry.SampleCount, lap.ProcessorVersion) = (data, index, samples.Count, 1);
        await db.SaveChangesAsync();
        return (world, ticks);
    }

    [Fact]
    public async Task A_Flying_Lap_Whose_Own_Samples_Started_Late_Becomes_Partial()
    {
        var (world, ticks) = await LapThatStartedLateAsync();
        world.Record(ticks);

        var status = await world.ReprocessAsync();

        status.LapsProcessed.Should().Be(1);
        var lap = await world.LapAsync(1);
        lap.Kind.Should().Be(LapKind.Partial);
        lap.IsValid.Should().BeFalse();
        lap.ProcessorVersion.Should().Be(LapProcessor.Version);
    }

    [Fact]
    public async Task A_Live_Lap_Joined_Near_Its_End_Does_Not_Count()
    {
        var world = new LapWorld();
        var id = await world.ProcessAsync(1, LapWorld.Drive(1, 0).Where(t => t.LapDistM >= 3760f).ToList());
        var row = await world.Service<SimLeaderboardService>().OnLapProcessedAsync(id);

        var lap = await world.LapAsync(1);
        lap.Kind.Should().Be(LapKind.Partial);
        lap.IsValid.Should().BeFalse();
        row!.Eligible.Should().BeFalse();
    }

    [Fact]
    public async Task A_Late_Lap_Is_Demoted_Also_When_Its_Recording_Runs_Past_The_Line()
    {
        var (world, ticks) = await LapThatStartedLateAsync();
        world.Record(ticks);
        // A few ticks over the line before the counter moves on.
        world.Record(Enumerable.Range(1, 4).Select(i =>
        {
            var over = new TickV2(ticks[^1].T + i * 50L, (float[])ticks[^1].V.Clone());
            over.V[TickLayout.LapDistM] = i * 3f;
            over.V[TickLayout.LapTimeMs] += i * 50f;
            return over;
        }));

        await world.ReprocessAsync();

        var lap = await world.LapAsync(1);
        lap.Kind.Should().Be(LapKind.Partial);
        lap.IsValid.Should().BeFalse();
    }
}
