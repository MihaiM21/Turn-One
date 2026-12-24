using Domain.Enums;
using Domain.Telemetry;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services.Laps;

/// <summary>
/// A session's best lap and lap count, worked out again after laps were rebuilt, edited or deleted.
/// Live processing only ever makes a best quicker.
/// </summary>
public class SessionAggregates
{
    private readonly TurnOneDbContext _db;

    public SessionAggregates(TurnOneDbContext db) => _db = db;

    /// <param name="goneTimesMs">Lap times that were changed or removed, so they can't stay on as the best.</param>
    /// <param name="removedLapNumber">The number of a deleted lap, when the lap count may have to go down.</param>
    public async Task RecomputeAsync(Guid sessionId, IReadOnlyCollection<int>? goneTimesMs = null, int? removedLapNumber = null, CancellationToken ct = default)
    {
        var session = await _db.TelemetrySessions.FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        if (session == null) return;

        var laps = await _db.TelemetryLaps.AsNoTracking().Where(l => l.SessionId == sessionId)
            .Select(l => new { l.LapNumber, l.LapTimeMs, l.IsValid, l.Kind })
            .ToListAsync(ct);

        var computed = laps
            .Where(l => l.IsValid && l.Kind == LapKind.Flying && LapPlausibility.IsPlausible(l.LapTimeMs, session.TrackLengthM))
            .Min(l => l.LapTimeMs);

        // Link can report a best from a lap that never reached us; that one stays.
        var current = session.BestLapMs;
        var keepCurrent = LapPlausibility.IsPlausible(current, session.TrackLengthM)
            && (computed == null || current < computed)
            && laps.All(l => l.LapTimeMs != current)
            && goneTimesMs?.Contains(current) != true;
        session.BestLapMs = keepCurrent ? current : computed ?? 0;

        var highest = laps.Count == 0 ? 0 : laps.Max(l => l.LapNumber);
        session.LapCount = removedLapNumber is { } removed && session.LapCount <= removed
            ? highest
            : Math.Max(session.LapCount, highest);

        await _db.SaveChangesAsync(ct);
    }
}
