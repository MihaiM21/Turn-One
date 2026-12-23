using System.Linq.Expressions;
using System.Reflection;
using Application.Telemetry;
using Domain.Enums;
using Domain.Telemetry;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services.Laps;

/// <summary>One lap with everything the checks look at. Never carries the telemetry itself.</summary>
public sealed class LapRow
{
    public Guid Id { get; init; }
    public Guid SessionId { get; init; }
    public Guid UserId { get; init; }
    public string Username { get; init; } = "";
    public SimSource Source { get; init; }
    public string Track { get; init; } = "";
    public string Car { get; init; } = "";
    public int LapNumber { get; init; }
    public int? LapTimeMs { get; init; }
    public int? Sector1Ms { get; init; }
    public int? Sector2Ms { get; init; }
    public int? Sector3Ms { get; init; }
    public bool IsValid { get; init; }
    public LapKind Kind { get; init; }
    public LapProcessingStatus Status { get; init; }
    public string? Error { get; init; }
    public int? ProcessorVersion { get; init; }
    public float MaxSpeedKmh { get; init; }
    public float? DistanceM { get; init; }
    /// <summary>The length the leaderboard check uses: the catalog layout's, else the session's.</summary>
    public float? TrackLengthM { get; init; }
    public float? SessionLengthM { get; init; }
    public DateTime RecordedAt { get; init; }
    public DateTime CreatedAt { get; init; }
    public int SessionBestMs { get; init; }
    public bool HasTelemetry { get; init; }
    public bool HasCorners { get; init; }
    public int CornerCount { get; init; }
    /// <summary>A valid flying lap of the session has this lap's time.</summary>
    public bool TimeSetByValidLap { get; init; }
    public bool HasBoard { get; init; }
    public int? BoardVersion { get; init; }
    public int? BoardLapTimeMs { get; init; }
    public bool BoardEligible { get; init; }
    public string? BoardReasons { get; init; }
    public DateTime? NoRawDataAt { get; init; }
    public DateTime? EditedAt { get; init; }
    public string? EditedBy { get; init; }
}

public sealed record LapProblem(string Key, Expression<Func<LapRow, bool>> Is);

/// <summary>How many laps have each problem; one row per lap before summing.</summary>
public sealed class LapProblemCounts
{
    public int Total { get; set; }
    public int Any { get; set; }
    public int Failed { get; set; }
    public int Stuck { get; set; }
    public int NoTelemetry { get; set; }
    public int OldVersion { get; set; }
    public int BadTime { get; set; }
    public int Sectors { get; set; }
    public int Distance { get; set; }
    public int Speed { get; set; }
    public int NoCorners { get; set; }
    public int Board { get; set; }
    public int SessionBest { get; set; }
}

/// <summary>
/// What can be wrong with a lap. Each problem is written once and used to count, to filter and to label a
/// lap, so it has to mean the same in SQL and in memory: nullable values are checked before they are compared.
/// </summary>
public static class LapProblems
{
    public const string Any = "any";
    public static readonly TimeSpan StuckAfter = TimeSpan.FromMinutes(10);

    /// <summary>Every problem, in the order the admin panel shows them.</summary>
    public static readonly IReadOnlyList<string> Keys = new[]
    {
        "failed", "stuck", "no_telemetry", "old_version", "bad_time", "sectors",
        "distance", "speed", "no_corners", "board", "session_best",
    };

    /// <summary>The problems rebuilding from raw data can solve.</summary>
    public static readonly IReadOnlySet<string> NeedRebuild = new HashSet<string>
    {
        "failed", "stuck", "no_telemetry", "old_version", "distance", "speed", "no_corners", "bad_time", "sectors",
    };

    public static IReadOnlyList<LapProblem> Define(DateTime now)
    {
        var stuckBefore = now - StuckAfter;
        return new LapProblem[]
        {
            new("failed", r => r.Status == LapProcessingStatus.Failed),
            new("stuck", r => r.Status == LapProcessingStatus.Pending && r.CreatedAt < stuckBefore),
            new("no_telemetry", r => r.Status == LapProcessingStatus.Legacy
                || (r.Status == LapProcessingStatus.Processed && !r.HasTelemetry)),
            new("old_version", r => r.Status == LapProcessingStatus.Processed
                && (r.ProcessorVersion == null || r.ProcessorVersion < LapProcessor.Version)
                // A repair already looked and found nothing to process it again from.
                && r.NoRawDataAt == null),
            // LapPlausibility.IsPlausible as SQL. "+ 1 >" stands for its truncation to whole milliseconds.
            new("bad_time", r => r.IsValid
                && !(r.LapTimeMs != null && r.LapTimeMs >= LapPlausibility.MinLapMs
                    && (r.SessionLengthM == null || r.SessionLengthM <= 0
                        || r.LapTimeMs + 1 > r.SessionLengthM / LapPlausibility.MaxAverageSpeedMps * 1000f))),
            new("sectors", r => r.IsValid && r.LapTimeMs != null && r.LapTimeMs > 0
                && r.Sector1Ms != null && r.Sector1Ms > 0 && r.Sector2Ms != null && r.Sector2Ms > 0 && r.Sector3Ms != null && r.Sector3Ms > 0
                && (r.Sector1Ms + r.Sector2Ms + r.Sector3Ms - r.LapTimeMs > LapValidator.SectorSumToleranceMs
                    || r.LapTimeMs - r.Sector1Ms - r.Sector2Ms - r.Sector3Ms > LapValidator.SectorSumToleranceMs)),
            new("distance", r => r.Status == LapProcessingStatus.Processed && r.Kind == LapKind.Flying
                && r.DistanceM != null && r.DistanceM > 0 && r.TrackLengthM != null && r.TrackLengthM > 0
                && (r.DistanceM / r.TrackLengthM < 1 - LapValidator.DistanceTolerance
                    || r.DistanceM / r.TrackLengthM > 1 + LapValidator.DistanceTolerance)),
            new("speed", r => r.MaxSpeedKmh > LapValidator.MaxPlausibleSpeedKmh),
            new("no_corners", r => r.IsValid && r.Status == LapProcessingStatus.Processed && r.Kind == LapKind.Flying && !r.HasCorners),
            new("board", r => r.Status == LapProcessingStatus.Processed
                && (!r.HasBoard || r.BoardVersion < LapValidator.Version || r.BoardLapTimeMs != r.LapTimeMs
                    || (r.BoardEligible && !r.IsValid))),
            // A valid lap the recompute would take as the best, or an invalid one holding it.
            new("session_best", r =>
                (r.IsValid && r.Kind == LapKind.Flying && r.LapTimeMs != null && r.LapTimeMs >= LapPlausibility.MinLapMs
                    && (r.SessionLengthM == null || r.SessionLengthM <= 0
                        || r.LapTimeMs + 1 > r.SessionLengthM / LapPlausibility.MaxAverageSpeedMps * 1000f)
                    && (r.LapTimeMs < r.SessionBestMs || r.SessionBestMs < LapPlausibility.MinLapMs
                        || (r.SessionLengthM != null && r.SessionLengthM > 0
                            && r.SessionBestMs + 1 <= r.SessionLengthM / LapPlausibility.MaxAverageSpeedMps * 1000f)))
                || (!r.IsValid && r.SessionBestMs > 0 && r.LapTimeMs != null && r.LapTimeMs == r.SessionBestMs && !r.TimeSetByValidLap)),
        };
    }

    public static Expression<Func<LapRow, bool>> AnyOf(IReadOnlyList<LapProblem> problems)
    {
        var row = Expression.Parameter(typeof(LapRow), "r");
        var body = problems.Select(p => BodyOf(p, row)).Aggregate(Expression.OrElse);
        return Expression.Lambda<Func<LapRow, bool>>(body, row);
    }

    /// <summary>All counts in one query.</summary>
    public static async Task<LapProblemCounts> CountAsync(IQueryable<LapRow> rows, IReadOnlyList<LapProblem> problems, CancellationToken ct = default)
    {
        var row = Expression.Parameter(typeof(LapRow), "r");
        MemberBinding Flag(string name, Expression when) => Expression.Bind(
            CountOf(name),
            Expression.Condition(when, Expression.Constant(1), Expression.Constant(0)));

        var bindings = new List<MemberBinding>
        {
            Flag(nameof(LapProblemCounts.Total), Expression.Constant(true)),
            Flag(nameof(LapProblemCounts.Any), problems.Select(p => BodyOf(p, row)).Aggregate(Expression.OrElse)),
        };
        // "no_corners" counts into NoCorners, and so on.
        bindings.AddRange(problems.Select(p => Flag(p.Key.Replace("_", ""), BodyOf(p, row))).ToList());

        var flags = Expression.Lambda<Func<LapRow, LapProblemCounts>>(
            Expression.MemberInit(Expression.New(typeof(LapProblemCounts)), bindings), row);

        // Not FirstOrDefaultAsync: its LIMIT makes PostgreSQL pick a plan twice as slow for this one row.
        var counts = await rows.Select(flags)
            .GroupBy(_ => 1)
            .Select(g => new LapProblemCounts
            {
                Total = g.Sum(f => f.Total),
                Any = g.Sum(f => f.Any),
                Failed = g.Sum(f => f.Failed),
                Stuck = g.Sum(f => f.Stuck),
                NoTelemetry = g.Sum(f => f.NoTelemetry),
                OldVersion = g.Sum(f => f.OldVersion),
                BadTime = g.Sum(f => f.BadTime),
                Sectors = g.Sum(f => f.Sectors),
                Distance = g.Sum(f => f.Distance),
                Speed = g.Sum(f => f.Speed),
                NoCorners = g.Sum(f => f.NoCorners),
                Board = g.Sum(f => f.Board),
                SessionBest = g.Sum(f => f.SessionBest),
            })
            .ToListAsync(ct);
        return counts.FirstOrDefault() ?? new LapProblemCounts();
    }

    public static int Of(this LapProblemCounts counts, string key) => (int)CountOf(key.Replace("_", "")).GetValue(counts)!;

    private static PropertyInfo CountOf(string name) => typeof(LapProblemCounts).GetProperty(name,
        BindingFlags.IgnoreCase | BindingFlags.Public | BindingFlags.Instance)!;

    private static Expression BodyOf(LapProblem problem, ParameterExpression row) =>
        new Swap(problem.Is.Parameters[0], row).Visit(problem.Is.Body);

    private sealed class Swap(ParameterExpression from, ParameterExpression to) : ExpressionVisitor
    {
        protected override Expression VisitParameter(ParameterExpression node) => node == from ? to : node;
    }
}
