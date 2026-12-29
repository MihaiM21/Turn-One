using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Domain.Telemetry;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Tests.Fixtures;

namespace Tests.Infrastructure;

/// <summary>PBI-005 / D5: a driver's own laps are free in full; a plan only opens other drivers' laps.</summary>
public class OwnLapAccessTests
{
    private static readonly string[] PaidBefore = { ChannelRegistry.Steer, ChannelRegistry.GLat, ChannelRegistry.GLong };

    private static TurnOneDbContext NewDb(string name) =>
        new(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(name).Options);

    /// <summary>A driver with one public session and three processed laps, seeded through the real processor.</summary>
    private static async Task<(User driver, Guid[] laps)> SeedDriverAsync(TurnOneDbContext db, string name, PlanType plan)
    {
        var driver = new User { Id = Guid.NewGuid(), Email = $"{name}@t.t", Username = name, Password = "x", Plan = plan };
        db.Users.Add(driver);
        db.SimUsers.Add(new SimUser { Id = Guid.NewGuid(), UserId = driver.Id });
        var session = new TelemetrySession
        {
            Id = Guid.NewGuid(),
            UserId = driver.Id,
            CarModel = "ferrari_296_gt3",
            Track = "Synth Ring",
            DriverName = name,
            SessionType = "practice",
            Source = SimSource.Acc,
            TrackId = "synth",
            TrackLengthM = 4000f,
            SectorCount = 3,
            SchemaVersion = 2,
            Visibility = TelemetryVisibility.Public,
        };
        db.TelemetrySessions.Add(session);
        await db.SaveChangesAsync();

        var processor = new LapProcessor(db, NullLogger<LapProcessor>.Instance);
        for (var lap = 1; lap <= 3; lap++)
        {
            await processor.ProcessAsync(new LapJob
            {
                Track = new LapTrackContext
                {
                    SessionId = session.Id,
                    UserId = driver.Id,
                    Source = SimSource.Acc,
                    TrackId = "synth",
                    TrackName = "Synth Ring",
                    TrackLengthM = 4000f,
                    SectorCount = 3,
                    CarId = session.CarModel,
                },
                LapNumber = lap,
                Ticks = new SyntheticLap { LapNumber = lap, SpeedScale = 1f - lap * 0.01f }.Generate(),
                LapStartedAt = DateTime.UtcNow,
            });
        }

        var ids = await db.TelemetryLaps.Where(l => l.SessionId == session.Id).OrderBy(l => l.LapNumber).Select(l => l.Id).ToArrayAsync();
        return (driver, ids);
    }

    [Fact]
    public async Task Free_Driver_Reads_Every_Channel_Of_Their_Own_Lap()
    {
        await using var db = NewDb(nameof(Free_Driver_Reads_Every_Channel_Of_Their_Own_Lap));
        var (me, laps) = await SeedDriverAsync(db, "me", PlanType.BASIC);
        var query = new LapTelemetryQueryService(db);

        var all = await query.GetLapTelemetryAsync(me.Id, PlanType.BASIC, laps[0], null, 2);
        var asked = await query.GetLapTelemetryAsync(me.Id, PlanType.BASIC, laps[0], PaidBefore, 2);

        all.Error.Should().Be(LapQueryError.None);
        all.Value!.Channels.Keys.Should().Contain(PaidBefore);
        asked.Value!.Channels.Keys.Should().Contain(PaidBefore);
    }

    [Fact]
    public async Task Free_Driver_Overlays_And_Compares_Two_Of_Their_Own_Laps()
    {
        await using var db = NewDb(nameof(Free_Driver_Overlays_And_Compares_Two_Of_Their_Own_Laps));
        var (me, laps) = await SeedDriverAsync(db, "me", PlanType.BASIC);
        var query = new LapTelemetryQueryService(db);
        var two = laps[..2];

        var overlay = await query.GetOverlayAsync(me.Id, PlanType.BASIC, two, two[0], null, 2);
        var corners = await query.CompareCornersAsync(me.Id, PlanType.BASIC, two);

        overlay.Error.Should().Be(LapQueryError.None);
        overlay.Value!.Channels.Should().Contain(PaidBefore);
        overlay.Value.Laps[1].DeltaMs.Should().NotBeNull();
        corners.Error.Should().Be(LapQueryError.None);
        corners.Value!.Rows.Should().NotBeEmpty();
    }

    [Fact]
    public async Task Free_Driver_Is_Capped_At_Two_Laps()
    {
        await using var db = NewDb(nameof(Free_Driver_Is_Capped_At_Two_Laps));
        var (me, laps) = await SeedDriverAsync(db, "me", PlanType.BASIC);
        var query = new LapTelemetryQueryService(db);

        (await query.GetOverlayAsync(me.Id, PlanType.BASIC, laps, laps[0], null, 2)).Error.Should().Be(LapQueryError.Forbidden);
        (await query.CompareCornersAsync(me.Id, PlanType.BASIC, laps)).Error.Should().Be(LapQueryError.Forbidden);
        (await query.GetOverlayAsync(me.Id, PlanType.PRO, laps, laps[0], null, 2)).Error.Should().Be(LapQueryError.None);
    }

    [Fact]
    public async Task Other_Drivers_Laps_Still_Need_A_Plan()
    {
        await using var db = NewDb(nameof(Other_Drivers_Laps_Still_Need_A_Plan));
        var (me, mine) = await SeedDriverAsync(db, "me", PlanType.BASIC);
        var (_, theirs) = await SeedDriverAsync(db, "rival", PlanType.PRO);
        var query = new LapTelemetryQueryService(db);
        var mixed = new[] { mine[0], theirs[0] };

        (await query.GetLapTelemetryAsync(me.Id, PlanType.BASIC, theirs[0], null, 2)).Error.Should().Be(LapQueryError.NotFound);
        (await query.GetOverlayAsync(me.Id, PlanType.BASIC, mixed, mixed[0], null, 2)).Error.Should().Be(LapQueryError.NotFound);
        (await query.CompareCornersAsync(me.Id, PlanType.BASIC, mixed)).Error.Should().Be(LapQueryError.NotFound);

        var paid = await query.GetOverlayAsync(me.Id, PlanType.PRO, mixed, mixed[0], null, 2);
        paid.Error.Should().Be(LapQueryError.None);
    }

    [Fact]
    public async Task New_Sessions_Never_Delete_A_Free_Drivers_Older_Ones()
    {
        await using var db = NewDb(nameof(New_Sessions_Never_Delete_A_Free_Drivers_Older_Ones));
        var driver = new User { Id = Guid.NewGuid(), Email = "f@t.t", Username = "free", Password = "x", Plan = PlanType.BASIC };
        db.Users.Add(driver);
        await db.SaveChangesAsync();
        var sessions = new TelemetrySessionService(db);
        var start = DateTime.UtcNow.AddDays(-30);

        for (var i = 0; i < 20; i++)
        {
            if (i % 2 == 0)
                await sessions.StartOrUpsertSessionAsync(Guid.NewGuid(), driver.Id, PlanType.BASIC, "car", "track", "free", "practice", TelemetryMode.Normal, start.AddDays(i));
            else
                await sessions.StartOrUpsertSessionV2Async(new StartSessionV2Request
                {
                    SessionId = Guid.NewGuid(),
                    UserId = driver.Id,
                    Plan = PlanType.BASIC,
                    Mode = TelemetryMode.Normal,
                    Source = SimSource.Acc,
                    TrackId = "synth",
                    TrackName = "Synth Ring",
                    StartedAt = start.AddDays(i),
                });
        }

        (await db.TelemetrySessions.CountAsync(s => s.UserId == driver.Id)).Should().Be(20);
    }
}
