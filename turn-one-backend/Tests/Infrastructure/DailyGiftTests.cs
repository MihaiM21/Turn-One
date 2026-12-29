using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;

namespace Tests.Infrastructure;

public class DailyGiftTests
{
    [Fact]
    public async Task A_Claimed_Gift_Is_In_The_Coin_History_Once()
    {
        await using var db = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var user = new User { Id = Guid.NewGuid(), Email = "t@t.t", Username = "tester", Password = "x", Coins = 10 };
        db.Users.Add(user);
        await db.SaveChangesAsync();
        var gifts = new DailyGiftService(db, new LevelSystemService(db));

        (await gifts.ClaimDailyGiftAsync(user.Id)).Awarded.Should().BeTrue();
        (await gifts.ClaimDailyGiftAsync(user.Id)).Awarded.Should().BeFalse("once a day");

        user.Coins.Should().Be(60);
        var row = await db.CoinTransactions.SingleAsync();
        row.Amount.Should().Be(50);
        row.Type.Should().Be(CoinTransactionType.DAILY_GIFT);
    }
}
