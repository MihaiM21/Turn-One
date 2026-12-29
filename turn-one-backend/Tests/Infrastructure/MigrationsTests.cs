using Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace Tests.Infrastructure;

public class MigrationsTests
{
    /// <summary>An entity changed without a migration stops the server at start, so it has to show here first.</summary>
    [Fact]
    public void Every_change_of_an_entity_has_its_migration()
    {
        using var db = new TurnOneDbContext(
            new DbContextOptionsBuilder<TurnOneDbContext>().UseNpgsql("Host=nowhere.invalid").Options);

        Assert.False(db.Database.HasPendingModelChanges());
    }
}
