using Application.Interfaces;
using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using Domain.Telemetry;
using Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Services.Laps;

public enum RebuildStatus
{
    Rebuilt,
    NoRawData,
    Unreachable,
    /// <summary>The raw data would make the lap worse than it is, so it wasn't touched.</summary>
    Kept,
    Failed,
}

/// <param name="Note">A sentence for a person.</param>
public sealed record RebuildResult(RebuildStatus Status, string Note);

/// <summary>A session opened for rebuilding; what has to be read once per session is remembered here.</summary>
public sealed class RawSession
{
    public required TelemetrySession Session { get; init; }
    public required PlanType Plan { get; init; }
    internal IReadOnlyList<V2LapBounds>? Bounds { get; set; }
}

public sealed record RawLap(IReadOnlyList<TickV2> Ticks, DateTime StartedAt, bool IsLegacy);

/// <summary>
/// Rebuilds one lap from the raw tick archive through the same <see cref="ILapProcessor"/> live laps use.
/// A rebuild never leaves a lap worse than it was.
/// </summary>
public class LapRebuilder
{
    public const string NoRawDataNote = "There is no raw data left for this lap.";
    public const string UnreachableNote = "InfluxDB didn't answer, so nothing was changed.";
    public const string KeptNote = "The raw data is no longer complete, so the lap was kept as it was.";
    public const string RebuiltNote = "Rebuilt from raw data.";
    public const string SkippedNote = "The raw data doesn't hold a usable lap, so it was marked as skipped.";
    public const string FailedNote = "The lap couldn't be rebuilt from its raw data.";

    public static readonly TimeSpan PingTimeout = TimeSpan.FromSeconds(3);

    // The limits live ingestion puts on one lap's buffer (LapBuffer).
    public const int MaxLapTicks = 24_000;
    public const int MaxLapSeconds = 1200;

    /// <summary>Read around a lap's own ticks so the cut rule sees what came before and after.</summary>
    private static readonly TimeSpan Padding = TimeSpan.FromSeconds(60);

    private const float FlushCoverage = 0.9f;

    private readonly TurnOneDbContext _db;
    private readonly ITelemetryTickRepository _ticks;
    private readonly ILapProcessor _processor;
    private readonly ILogger<LapRebuilder> _logger;

    public LapRebuilder(TurnOneDbContext db, ITelemetryTickRepository ticks, ILapProcessor processor, ILogger<LapRebuilder> logger)
    {
        _db = db;
        _ticks = ticks;
        _processor = processor;
        _logger = logger;
    }

    /// <summary>Set once the archive stopped answering, so the remaining laps don't each wait for it.</summary>
    public bool ArchiveDown { get; private set; }

    public async Task<bool> CheckArchiveAsync()
    {
        ArchiveDown = !await _ticks.PingAsync(PingTimeout);
        return !ArchiveDown;
    }

    public async Task<RawSession?> OpenAsync(Guid sessionId, CancellationToken ct = default)
    {
        var session = await _db.TelemetrySessions.AsNoTracking().Include(s => s.TrackProfile)
            .FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        if (session == null) return null;
        var plan = await _db.Users.Where(u => u.Id == session.UserId).Select(u => (PlanType?)u.Plan).FirstOrDefaultAsync(ct);
        return new RawSession { Session = session, Plan = plan ?? PlanType.BASIC };
    }

    /// <summary>The raw ticks of one lap, or null when the archive has none. Throws when it doesn't answer.</summary>
    public async Task<RawLap?> ReadAsync(RawSession raw, int lapNumber)
    {
        var session = raw.Session;
        var length = LengthOf(session);

        if (session.SchemaVersion == 1)
        {
            var (start, end) = await _ticks.GetLapBoundsForRebuildAsync(raw.Plan, session.Id, lapNumber);
            if (start == null || end == null) return null;
            var rows = await _ticks.GetLapTicksRawAsync(session.Id, start.Value, end.Value);
            var converted = LegacyTickAdapter.Convert(rows, length);
            return converted.Count < 2 ? null : new RawLap(converted, start.Value, true);
        }

        raw.Bounds ??= await _ticks.GetV2LapBoundsAsync(session.Id);
        var bounds = raw.Bounds.FirstOrDefault(b => b.Lap == lapNumber);
        if (bounds == null) return null;

        var rawTicks = await _ticks.GetLapTicksRawAsync(session.Id, bounds.Start - Padding, bounds.End + Padding);
        var ticks = rawTicks.Where(t => t.MsgType == ChannelRegistry.Tick).OrderBy(t => t.Time).Select(ToTick).ToList();
        var lap = SelectLapTicks(ticks, lapNumber, session.TrackLengthM);
        return lap == null || lap.Count < 2
            ? null
            : new RawLap(lap, DateTimeOffset.FromUnixTimeMilliseconds(lap[0].T).UtcDateTime, false);
    }

    /// <summary>
    /// Runs <see cref="LapCutRule"/> over the recording, as live ingestion did, and returns the last buffer
    /// it cut for the lap. A buffer that was still open counts when the session would have flushed it, or
    /// when there is nothing else.
    /// </summary>
    public static List<TickV2>? SelectLapTicks(IReadOnlyList<TickV2> ticks, int lapNumber, float? trackLengthM)
    {
        var current = 0;
        List<TickV2>? buffer = null, cut = null;

        foreach (var tick in ticks)
        {
            var lastLapTime = buffer is { Count: > 0 } ? buffer[^1].LapTimeMs : float.NaN;
            var decision = LapCutRule.Decide(current, tick.Lap, tick.LapDistM, trackLengthM, lastLapTime, tick.LapTimeMs);
            if (decision == LapCutDecision.Continue)
            {
                (buffer ??= new()).Add(tick);
                continue;
            }

            if (decision == LapCutDecision.CutAndStart && current == lapNumber && buffer != null) cut = buffer;
            buffer = new() { tick };
            current = tick.Lap;
        }

        var open = current == lapNumber ? buffer : null;
        if (open == null) return cut;
        if (cut == null) return open;
        return trackLengthM is > 0 && open[^1].LapDistM >= FlushCoverage * trackLengthM.Value ? open : cut;
    }

    public async Task<RebuildResult> RebuildAsync(RawSession raw, TelemetryLap lap, CancellationToken ct = default)
    {
        if (ArchiveDown) return new(RebuildStatus.Unreachable, UnreachableNote);

        RawLap? data;
        try
        {
            data = await ReadAsync(raw, lap.LapNumber);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Could not read the raw ticks of session {SessionId} lap {Lap}", raw.Session.Id, lap.LapNumber);
            await CheckArchiveAsync();
            return new(RebuildStatus.Unreachable, UnreachableNote);
        }
        if (data == null) return new(RebuildStatus.NoRawData, NoRawDataNote);

        var session = raw.Session;
        var track = new LapTrackContext
        {
            SessionId = session.Id,
            UserId = session.UserId,
            Source = session.Source,
            TrackId = session.TrackId,
            TrackName = session.Track,
            TrackLengthM = session.TrackLengthM,
            SectorCount = session.SectorCount,
            CarId = session.CarId,
        };

        var overflow = data.Ticks.Count > MaxLapTicks || data.Ticks[^1].T - data.Ticks[0].T > MaxLapSeconds * 1000L;
        var hasTelemetry = await _db.LapTelemetries.AnyAsync(t => t.TelemetryLapId == lap.Id, ct);
        var length = LapProcessor.ResolveTrackLength(track, session.TrackLengthM, session.TrackProfile?.LengthM);
        if (WouldMakeWorse(lap, hasTelemetry, data, length, overflow)) return new(RebuildStatus.Kept, KeptNote);

        var result = await _processor.ProcessAsync(new LapJob
        {
            Track = track,
            LapNumber = lap.LapNumber,
            Ticks = data.Ticks,
            LapStartedAt = data.StartedAt,
            LapTimeOverrideMs = LapPlausibility.IsPlausible(lap.LapTimeMs, LengthOf(session)) ? lap.LapTimeMs : null,
            Complete = StoredTiming(lap, LengthOf(session)),
            IsLegacy = data.IsLegacy,
            SkipReason = overflow ? "overflow" : null,
        }, ct);

        return result.Status switch
        {
            LapProcessingStatus.Failed => new(RebuildStatus.Failed, FailedNote),
            LapProcessingStatus.Skipped => new(RebuildStatus.Rebuilt, SkippedNote),
            _ => new(RebuildStatus.Rebuilt, RebuiltNote),
        };
    }

    private static bool WouldMakeWorse(TelemetryLap lap, bool hasTelemetry, RawLap data, float? length, bool overflow)
    {
        var normalized = LapDistanceNormalizer.Normalize(data.Ticks, length);
        var skipped = overflow || normalized.Kind == LapKind.Aborted || normalized.Ticks.Count < 2;

        // A recording that lost its beginning still ends at the line, so the start has to be looked at too.
        var first = data.Ticks[0];
        var startsLate = length is > 0 && normalized.DistanceSource == DistanceSource.LapDistance
            && normalized.DistanceM.Length > 0 && normalized.DistanceM[0] > LapValidator.DistanceTolerance * length.Value
            && !(first.Has(TickLayout.Pit) && first.Pit >= 1);

        if (!hasTelemetry) return startsLate || (skipped && lap.IsValid);

        // Never worse means compared with what the lap was: one that already fell short can be measured
        // again, as long as no less of it is covered.
        var wasShort = lap.Kind is LapKind.Partial or LapKind.Aborted;
        var covered = wasShort && normalized.DistanceM.Length > 0 ? normalized.LengthM - normalized.DistanceM[0] : normalized.LengthM;

        return skipped
            || (!wasShort && (startsLate || normalized.Kind == LapKind.Partial))
            || (lap.LapDistanceM is > 0 && covered < lap.LapDistanceM.Value * (1 - LapValidator.DistanceTolerance));
    }

    /// <summary>
    /// The raw archive has no <c>lap_complete</c> frame, so what the row already holds stands in for it:
    /// the sim's time and its verdict. A time or sectors that can't be right are measured again.
    /// </summary>
    private static LapCompleteInfo StoredTiming(TelemetryLap lap, float? length)
    {
        var time = LapPlausibility.IsPlausible(lap.LapTimeMs, length) ? lap.LapTimeMs!.Value : 0;
        var sectors = lap.SectorsMs;
        var sectorsAddUp = time > 0 && sectors.All(v => v is > 0)
            && Math.Abs(sectors.Sum(v => v!.Value) - time) <= LapValidator.SectorSumToleranceMs;

        return new LapCompleteInfo
        {
            Lap = lap.LapNumber,
            LapTimeMs = time,
            SectorsMs = sectorsAddUp ? sectors.Select(v => v!.Value).ToArray() : null,
            Valid = lap.IsValid ? true
                : lap.ProcessingStatus == LapProcessingStatus.Processed && lap.Kind == LapKind.Flying ? false
                : null,
            Pit = lap.Kind is LapKind.Pit or LapKind.InLap or LapKind.OutLap,
            FuelUsedL = lap.FuelUsed > 0 ? lap.FuelUsed : null,
        };
    }

    private static float? LengthOf(TelemetrySession session)
    {
        var length = session.TrackLengthM ?? session.TrackProfile?.LengthM;
        return length is > 0 ? length : AccTrackLengths.Lookup(session.TrackId);
    }

    private static TickV2 ToTick(RawTick raw)
    {
        var tick = TickV2.Empty(new DateTimeOffset(raw.Time, TimeSpan.Zero).ToUnixTimeMilliseconds());
        foreach (var (key, value) in raw.Fields)
            if (TickLayout.TryOrdinal(key, out var ordinal))
                tick.V[ordinal] = (float)value;
        return tick;
    }
}
