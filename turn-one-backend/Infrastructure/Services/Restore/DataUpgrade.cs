using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Services.Restore;

/// <summary>What brings a database up to this version, at every start and after a restore.</summary>
public static class DataUpgrade
{
    public static void Migrate(TurnOneDbContext db, ILogger logger)
    {
        logger.LogInformation("Applying database migrations...");
        db.Database.Migrate();
        logger.LogInformation("Database migrations applied successfully");
    }

    /// <summary>The data tasks, all of which can run again and again.</summary>
    public static async Task SeedAsync(IServiceProvider services, ILogger logger)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TurnOneDbContext>();

        // Curated track / car catalog for leaderboards (idempotent)
        await CatalogService.SeedAsync(db);

        // One profile per circuit, however its id was spelled (idempotent). Laps still work without it,
        // so a failure is logged and tried again at the next start instead of keeping the site down.
        try
        {
            using var mergeScope = services.CreateScope();
            var merges = await TrackProfileMerger.RunAsync(mergeScope.ServiceProvider.GetRequiredService<TurnOneDbContext>());
            foreach (var m in merges)
                logger.LogInformation("Track profile {Source}/{TrackId} (was {KeptTrackId}): {Profiles} merged into {KeptId}, {Sessions} sessions and {Corners} corners moved",
                    m.Source, m.TrackId, m.KeptTrackId, m.ProfilesMerged, m.KeptId, m.SessionsMoved, m.CornersMoved);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Merging duplicate track profiles failed; trying again at the next start");
        }

        // Seed trivia questions
        logger.LogInformation("Seeding trivia questions...");
        await TriviaSeeder.SeedTriviaQuestions(db);
        logger.LogInformation("Trivia questions seeded successfully");
    }
}
