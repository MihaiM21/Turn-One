using Domain.Entities;
using FluentAssertions;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Tests.Fixtures;

namespace Tests.Infrastructure;

public class TelemetryEraserTests
{
    private static LapWorld Recorded()
    {
        var world = new LapWorld();
        world.Record(LapWorld.Drive(1, 0));
        return world;
    }

    [Fact]
    public async Task A_Deleted_Session_Takes_Its_Raw_Telemetry_With_It()
    {
        var world = Recorded();
        await using var db = world.Db();

        (await new TelemetryEraser(db, world.Ticks).EraseSessionAsync(world.SessionId, world.UserId)).Should().BeTrue();

        world.Ticks.Has(world.SessionId).Should().BeFalse();
        (await db.TelemetrySessions.AnyAsync()).Should().BeFalse();
    }

    [Fact]
    public async Task Somebody_Elses_Session_Stays()
    {
        var world = Recorded();
        await using var db = world.Db();

        (await new TelemetryEraser(db, world.Ticks).EraseSessionAsync(world.SessionId, Guid.NewGuid())).Should().BeFalse();

        world.Ticks.Has(world.SessionId).Should().BeTrue();
        (await db.TelemetrySessions.AnyAsync()).Should().BeTrue();
    }

    [Fact]
    public async Task While_The_Archive_Is_Down_Nothing_Is_Deleted()
    {
        var world = Recorded();
        world.Ticks.Down = true;
        await using var db = world.Db();
        var eraser = new TelemetryEraser(db, world.Ticks);

        await eraser.Invoking(e => e.EraseSessionAsync(world.SessionId, world.UserId)).Should().ThrowAsync<HttpRequestException>();

        (await db.TelemetrySessions.AnyAsync()).Should().BeTrue();
    }

    [Fact]
    public async Task An_Accounts_Raw_Telemetry_Goes_And_Nobody_Elses()
    {
        var world = Recorded();
        var other = Guid.NewGuid();
        world.Ticks.Add(other, LapWorld.Drive(1, 0));
        await using var db = world.Db();
        db.TelemetrySessions.Add(new TelemetrySession { Id = other, UserId = Guid.NewGuid(), CarModel = "c", Track = "t", DriverName = "d", SessionType = "race" });
        await db.SaveChangesAsync();

        await new TelemetryEraser(db, world.Ticks).EraseRawOfAsync(world.UserId);

        world.Ticks.Has(world.SessionId).Should().BeFalse();
        world.Ticks.Has(other).Should().BeTrue();
    }
}
