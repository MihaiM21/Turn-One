using Domain.Entities;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace Tests.Infrastructure;

/// <summary>The totals are open to everybody, so they follow each driver's choice for the boards.</summary>
public class DriverTotalsTests
{
    private static TurnOneDbContext NewDb() =>
        new(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    private static User AddDriver(TurnOneDbContext db, string name, double km, LeaderboardVisibility visibility)
    {
        var user = new User { Id = Guid.NewGuid(), Email = $"{name}@t.t", Username = name, Password = "x" };
        db.Users.Add(user);
        db.SimUsers.Add(new SimUser { Id = Guid.NewGuid(), UserId = user.Id, User = user, TotalDistanceKm = km, LeaderboardVisibility = visibility });
        return user;
    }

    [Fact]
    public async Task Totals_Name_A_Driver_Only_The_Way_They_Chose()
    {
        await using var db = NewDb();
        AddDriver(db, "open", 100, LeaderboardVisibility.Public);
        var shy = AddDriver(db, "shy", 200, LeaderboardVisibility.Anonymous);
        AddDriver(db, "gone", 300, LeaderboardVisibility.Hidden);
        await db.SaveChangesAsync();

        var rows = await new TelemetrySessionService(db).GetDriverTotalsAsync();

        rows.Select(r => r.Username).Should().Equal(SimLeaderboardService.AnonymousName(shy.Id), "open");
        rows.Should().NotContain(r => r.Id == shy.Id, "a user id would give an anonymous driver away");
    }

    [Fact]
    public async Task Hidden_Drivers_Do_Not_Use_Up_Places()
    {
        await using var db = NewDb();
        AddDriver(db, "gone", 300, LeaderboardVisibility.Hidden);
        AddDriver(db, "open", 100, LeaderboardVisibility.Public);
        await db.SaveChangesAsync();

        (await new TelemetrySessionService(db).GetDriverTotalsAsync(1)).Should().ContainSingle().Which.Username.Should().Be("open");
    }
}
