using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using Domain.Telemetry;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

/// <summary>
/// Brings stored track profiles in line with <see cref="SimIds.Normalize"/>: a profile saved under another
/// spelling is renamed, and profiles that turn out to be the same circuit become one. Sessions and corners
/// move to the profile that stays; no session or lap is ever deleted. Runs at every start and does nothing
/// once the ids are clean.
/// </summary>
public static class TrackProfileMerger
{
    /// <summary>Learned corners are only pooled when both profiles agree on the length to within this share.</summary>
    private const float LengthTolerance = 0.01f;

    public sealed record Result(SimSource Source, string TrackId, Guid KeptId, string KeptTrackId, int ProfilesMerged, int SessionsMoved, int CornersMoved);

    public static async Task<IReadOnlyList<Result>> RunAsync(TurnOneDbContext db, CancellationToken ct = default)
    {
        var ids = await db.TrackProfiles.Select(p => new { p.Id, p.Source, p.TrackId }).ToListAsync(ct);
        var toFix = ids
            .Select(p => (p.Id, p.Source, p.TrackId, Key: SimIds.Normalize(p.TrackId)))
            .Where(p => p.Key != null)
            .GroupBy(p => (p.Source, Key: p.Key!))
            .Where(g => g.Count() > 1 || g.Any(p => p.TrackId != g.Key.Key))
            .ToList();

        var results = new List<Result>();
        foreach (var group in toFix)
        {
            var groupIds = group.Select(p => p.Id).ToList();
            results.Add(await MergeAsync(db, group.Key.Source, group.Key.Key, groupIds, ct));
            // One save per circuit, so each is done completely or not at all.
            await db.SaveChangesAsync(ct);
        }
        return results;
    }

    private static async Task<Result> MergeAsync(TurnOneDbContext db, SimSource source, string trackId, List<Guid> ids, CancellationToken ct)
    {
        var profiles = await db.TrackProfiles.Where(p => ids.Contains(p.Id)).ToListAsync(ct);
        var kept = profiles
            .OrderByDescending(p => TrackProfileBuilder.ParseReference(p.ReferenceCorners).Count > 0)
            .ThenByDescending(p => p.Status)
            .ThenByDescending(p => p.LapSampleCount)
            .ThenBy(p => p.CreatedAt)
            .ThenBy(p => p.Id)
            .First();
        var keptTrackId = kept.TrackId;
        var others = profiles.Where(p => p != kept).ToList();
        var otherIds = others.Select(p => p.Id).ToList();

        foreach (var other in others) FillGaps(kept, other);

        var sessions = await db.TelemetrySessions
            .Where(s => s.TrackProfileId != null && otherIds.Contains(s.TrackProfileId.Value)).ToListAsync(ct);
        foreach (var session in sessions) session.TrackProfileId = kept.Id;

        // A reference index only means something within one profile, so moved corners are matched again.
        var reference = TrackProfileBuilder.ParseReference(kept.ReferenceCorners);
        var corners = await db.LapCorners
            .Where(c => c.TrackProfileId != null && otherIds.Contains(c.TrackProfileId.Value)).ToListAsync(ct);
        foreach (var lap in corners.GroupBy(c => c.TelemetryLapId))
        {
            var pairs = lap.Select(row => (row, match: new DetectedCorner { ApexM = row.ApexM })).ToList();
            TrackProfileBuilder.Match(pairs.Select(p => p.match).ToList(), reference);
            foreach (var (row, match) in pairs)
            {
                row.TrackProfileId = kept.Id;
                row.ProfileVersion = kept.Version;
                row.RefCornerIndex = (short?)match.RefIndex;
            }
        }

        db.TrackProfiles.RemoveRange(others);
        kept.TrackId = trackId;
        kept.UpdatedAt = DateTime.UtcNow;
        return new Result(source, trackId, kept.Id, keptTrackId, others.Count, sessions.Count, corners.Count);
    }

    /// <summary>Takes what the other profile knows and this one doesn't.</summary>
    private static void FillGaps(TrackProfile kept, TrackProfile other)
    {
        // Two provisional profiles each hold part of the laps the corners are learned from.
        var sameLength = kept.LengthM <= 0 || other.LengthM <= 0
            || MathF.Abs(kept.LengthM - other.LengthM) <= LengthTolerance * kept.LengthM;
        if (kept.Status != TrackProfileStatus.Provisional)
        {
            kept.LapSampleCount += other.LapSampleCount;
        }
        else if (sameLength && other.LapSampleCount > 0)
        {
            var samples = TrackProfileBuilder.ParseSamples(other.CornerSamples);
            samples.Laps.AddRange(TrackProfileBuilder.ParseSamples(kept.CornerSamples).Laps);
            samples.Laps = samples.Laps.TakeLast(TrackProfileBuilder.MaxSampleLaps).ToList();
            kept.CornerSamples = TrackProfileBuilder.SerializeSamples(samples);
            kept.LapSampleCount += other.LapSampleCount;
        }

        if (kept.LengthM <= 0) kept.LengthM = other.LengthM;
        if (kept.SectorBoundariesM.Length == 0 && kept.SectorCount == other.SectorCount) kept.SectorBoundariesM = other.SectorBoundariesM;
        kept.Centerline ??= other.Centerline;
        kept.DetectorOverrides ??= other.DetectorOverrides;
        // A profile created without a name shows the raw id; prefer a real name.
        if (kept.DisplayName == kept.TrackId && other.DisplayName != other.TrackId) kept.DisplayName = other.DisplayName;
    }
}
