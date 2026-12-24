using Application.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

/// <summary>
/// Deletes what a driver recorded, the raw telemetry included. That goes first: when InfluxDB doesn't answer this
/// throws and nothing has been deleted, so it can be asked again and no recording is left without an owner.
/// </summary>
public sealed class TelemetryEraser(TurnOneDbContext db, ITelemetryTickRepository ticks)
{
    /// <summary>False when there is no such session, or it is somebody else's.</summary>
    public async Task<bool> EraseSessionAsync(Guid sessionId, Guid userId)
    {
        var session = await db.TelemetrySessions.FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId);
        if (session == null) return false;

        await ticks.DeleteSessionAsync(sessionId);
        db.TelemetrySessions.Remove(session);
        await db.SaveChangesAsync();
        return true;
    }

    /// <summary>The raw telemetry of an account that is about to be deleted; the database takes the rest with it.</summary>
    public async Task EraseRawOfAsync(Guid userId)
    {
        foreach (var id in await db.TelemetrySessions.Where(s => s.UserId == userId).Select(s => s.Id).ToListAsync())
            await ticks.DeleteSessionAsync(id);
    }
}
