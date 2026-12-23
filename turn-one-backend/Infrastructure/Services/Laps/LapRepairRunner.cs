using Application.DTOs;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Services.Laps;

/// <summary>
/// Repairs laps one session at a time: rebuild those whose problems need it, check the leaderboards,
/// work out the session's best again, then see what is left.
/// </summary>
public class LapRepairRunner
{
    public const string CheckedNote = "Checked again for the leaderboards.";
    public const string FailedNote = "The repair didn't finish for this lap.";

    private static readonly TimeSpan InterLapDelay = TimeSpan.FromMilliseconds(50);

    private readonly TurnOneDbContext _db;
    private readonly AdminLapService _laps;
    private readonly LapRebuilder _rebuilder;
    private readonly SimLeaderboardService _boards;
    private readonly SessionAggregates _aggregates;
    private readonly LapRepairJobStore _store;
    private readonly ILogger<LapRepairRunner> _logger;

    public LapRepairRunner(TurnOneDbContext db, AdminLapService laps, LapRebuilder rebuilder, SimLeaderboardService boards,
        SessionAggregates aggregates, LapRepairJobStore store, ILogger<LapRepairRunner> logger)
    {
        _db = db;
        _laps = laps;
        _rebuilder = rebuilder;
        _boards = boards;
        _aggregates = aggregates;
        _store = store;
        _logger = logger;
    }

    public async Task RunAsync(LapRepairWork work, CancellationToken ct = default)
    {
        _store.Update(work.JobId, j => j.State = "running");
        _logger.LogInformation("Admin {AdminId} started repair {JobId} of {Count} laps (rebuild all: {Rebuild})",
            work.AdminId, work.JobId, work.LapIds.Count, work.Rebuild);
        try
        {
            await _rebuilder.CheckArchiveAsync();

            var ids = work.LapIds.ToList();
            var sessionOf = await _db.TelemetryLaps.Where(l => ids.Contains(l.Id))
                .Select(l => new { l.Id, l.SessionId }).ToDictionaryAsync(l => l.Id, l => l.SessionId, ct);
            var found = ids.Where(sessionOf.ContainsKey).ToList();
            _store.Update(work.JobId, j => j.Total = found.Count);

            foreach (var session in found.GroupBy(id => sessionOf[id]))
                await RepairSessionAsync(work, session.Key, session.ToList(), ct);

            _store.Update(work.JobId, j => { j.State = "done"; j.FinishedAt = DateTime.UtcNow; });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Repair {JobId} stopped", work.JobId);
            _store.Update(work.JobId, j =>
            {
                j.State = "failed";
                j.FinishedAt = DateTime.UtcNow;
                j.Problem = "The repair stopped because of a server error.";
            });
        }
    }

    private async Task RepairSessionAsync(LapRepairWork work, Guid sessionId, List<Guid> lapIds, CancellationToken ct)
    {
        _db.ChangeTracker.Clear();
        var before = await _laps.LoadAsync(lapIds, ct);
        var raw = await _rebuilder.OpenAsync(sessionId, ct);
        var attempts = new Dictionary<Guid, (bool Rebuilt, bool Failed, string Note)>();
        var goneTimes = new List<int>();

        foreach (var lap in before)
        {
            ct.ThrowIfCancellationRequested();
            var rebuilt = false;
            var note = CheckedNote;
            try
            {
                _db.ChangeTracker.Clear();
                var failed = false;
                if (raw != null && (work.Rebuild || lap.Problems.Any(LapProblems.NeedRebuild.Contains)))
                {
                    var entity = await _db.TelemetryLaps.AsNoTracking().FirstAsync(l => l.Id == lap.Id, ct);
                    var result = await _rebuilder.RebuildAsync(raw, entity, ct);
                    rebuilt = result.Status == RebuildStatus.Rebuilt;
                    failed = result.Status == RebuildStatus.Failed;
                    note = result.Note;
                    if (rebuilt)
                    {
                        var time = await _db.TelemetryLaps.Where(l => l.Id == lap.Id).Select(l => l.LapTimeMs).FirstOrDefaultAsync(ct);
                        if (lap.LapTimeMs is { } old && old != time) goneTimes.Add(old);
                        _logger.LogInformation("Repair by admin {AdminId} rebuilt lap {LapId}: time {OldTime} -> {NewTime} ms",
                            work.AdminId, lap.Id, lap.LapTimeMs, time);
                    }
                }

                _db.ChangeTracker.Clear();
                await _boards.OnLapProcessedAsync(lap.Id);
                attempts[lap.Id] = (rebuilt, failed, note);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "Repair of lap {LapId} failed", lap.Id);
                attempts[lap.Id] = (rebuilt, true, FailedNote);
            }

            // Rebuilding is heavy; leave room between two so live laps aren't starved. Checks are cheap.
            if (rebuilt) await Task.Delay(InterLapDelay, ct);
        }

        _db.ChangeTracker.Clear();
        await _aggregates.RecomputeAsync(sessionId, goneTimes, ct: ct);
        var after = (await _laps.LoadAsync(lapIds, ct)).ToDictionary(l => l.Id);
        var withoutRawData = await _db.TelemetryLaps.Where(l => lapIds.Contains(l.Id) && l.NoRawDataAt != null)
            .Select(l => l.Id).ToListAsync(ct);

        foreach (var lap in before)
        {
            var (rebuilt, failed, note) = attempts[lap.Id];
            var left = after.TryGetValue(lap.Id, out var now) ? now.Problems : Array.Empty<string>();
            // "old_version" goes away when there is nothing to process again from; that repaired nothing.
            var unsolved = withoutRawData.Contains(lap.Id) && lap.Problems.Contains("old_version")
                ? left.Append("old_version").ToList()
                : left;
            _store.Add(work.JobId, new LapRepairResultDto(lap.Id, lap.Driver.Username, lap.Track, lap.LapNumber,
                OutcomeOf(lap.Problems, unsolved, rebuilt, failed, note), note, left));
        }
    }

    private static string OutcomeOf(IReadOnlyList<string> before, IReadOnlyList<string> left, bool rebuilt, bool failed, string note)
    {
        if (failed) return "failed";
        if (before.Count > 0 && left.Count == 0) return "fixed";
        if (rebuilt || before.Except(left).Any()) return "improved";
        // Checking the boards was all there was to do, and something is still wrong.
        return left.Count > 0 && note == CheckedNote ? "improved" : "unchanged";
    }
}
