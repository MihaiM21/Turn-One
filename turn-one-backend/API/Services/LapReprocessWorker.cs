using System.Threading.Channels;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Infrastructure;
using Infrastructure.Services;
using Infrastructure.Services.Laps;
using Infrastructure.Services.Restore;
using Microsoft.EntityFrameworkCore;

namespace API.Services;

/// <summary>
/// Drains the reprocess-job channel: resolves which sessions/laps a request covers, then reprocesses
/// them one session at a time (newest first) through <see cref="LapRebuilder"/>, then checks the
/// leaderboards and the session's best again. See Task C4 in the lap-telemetry
/// API work item and <c>docs/architecture/sim-telemetry-protocol-v2.md</c>.
/// </summary>
public class LapReprocessWorker : BackgroundService
{
    private static readonly TimeSpan InterLapDelay = TimeSpan.FromMilliseconds(50);

    private readonly Channel<ReprocessJob> _channel;
    private readonly LapReprocessJobStore _store;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<LapReprocessWorker> _logger;
    private readonly MaintenanceGate _gate;

    public LapReprocessWorker(
        Channel<ReprocessJob> channel,
        LapReprocessJobStore store,
        IServiceScopeFactory scopeFactory,
        ILogger<LapReprocessWorker> logger,
        MaintenanceGate gate)
    {
        _channel = channel;
        _store = store;
        _scopeFactory = scopeFactory;
        _logger = logger;
        _gate = gate;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("Lap Reprocess Worker started");

        while (!stoppingToken.IsCancellationRequested)
        {
            ReprocessJob job;
            try
            {
                job = await _channel.Reader.ReadAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }

            try
            {
                var generation = _gate.Generation;
                using var work = await _gate.EnterWorkAsync(stoppingToken);
                if (generation != _gate.Generation)
                {
                    Stopped(job.JobId);
                    continue;
                }
                await RunJobAsync(job, stoppingToken);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Reprocess job {JobId} failed", job.JobId);
                _store.Update(job.JobId, s =>
                {
                    s.State = "Failed";
                    s.LastError = ex.Message;
                    s.FinishedAt = DateTime.UtcNow;
                });
            }
        }
    }

    private async Task RunJobAsync(ReprocessJob job, CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TurnOneDbContext>();
        var rebuilder = scope.ServiceProvider.GetRequiredService<LapRebuilder>();
        var aggregates = scope.ServiceProvider.GetRequiredService<SessionAggregates>();
        var leaderboards = scope.ServiceProvider.GetRequiredService<SimLeaderboardService>();

        var req = job.Request;
        IQueryable<TelemetrySession> query = db.TelemetrySessions;
        if (job.RestrictToUser is { } uid) query = query.Where(s => s.UserId == uid);
        if (req.SessionIds is { Length: > 0 } ids) query = query.Where(s => ids.Contains(s.Id));
        if (req.From is { } from) query = query.Where(s => s.StartedAt >= from);
        if (req.To is { } to) query = query.Where(s => s.StartedAt <= to);

        var sessionIds = await query.OrderByDescending(s => s.StartedAt).Select(s => s.Id).ToListAsync(ct);

        _store.Update(job.JobId, s =>
        {
            s.State = "Running";
            s.SessionsTotal = sessionIds.Count;
        });

        await rebuilder.CheckArchiveAsync();

        foreach (var sessionId in sessionIds)
        {
            if (ct.IsCancellationRequested || _gate.IsClosed) break;

            var laps = await db.TelemetryLaps.AsNoTracking()
                .Where(l => l.SessionId == sessionId)
                .Where(l => req.Force || l.ProcessingStatus == LapProcessingStatus.Legacy || l.ProcessingStatus == LapProcessingStatus.Failed)
                .Where(l => job.LapNumber == null || l.LapNumber == job.LapNumber)
                .OrderBy(l => l.LapNumber)
                .ToListAsync(ct);
            if (laps.Count > 0 && await rebuilder.OpenAsync(sessionId, ct) is { } raw)
                await ReprocessSessionAsync(raw, laps, db, rebuilder, leaderboards, aggregates, job.JobId, ct);

            _store.Update(job.JobId, s => s.SessionsDone++);
        }

        if (_gate.IsClosed)
        {
            Stopped(job.JobId);
            return;
        }

        _store.Update(job.JobId, s =>
        {
            s.State = "Completed";
            s.FinishedAt = DateTime.UtcNow;
        });
    }

    private void Stopped(Guid jobId) => _store.Update(jobId, s =>
    {
        s.State = "Failed";
        s.LastError = "Stopped for a restore.";
        s.FinishedAt = DateTime.UtcNow;
    });

    private async Task ReprocessSessionAsync(
        RawSession raw,
        List<TelemetryLap> laps,
        TurnOneDbContext db,
        LapRebuilder rebuilder,
        SimLeaderboardService leaderboards,
        SessionAggregates aggregates,
        Guid jobId,
        CancellationToken ct)
    {
        var goneTimes = new List<int>();
        var rebuilt = false;

        foreach (var lap in laps)
        {
            if (ct.IsCancellationRequested || _gate.IsClosed) break;
            try
            {
                db.ChangeTracker.Clear();
                var result = await rebuilder.RebuildAsync(raw, lap, ct);
                if (result.Status != RebuildStatus.Rebuilt)
                {
                    _store.Update(jobId, s =>
                    {
                        s.LapsFailed++;
                        s.LastError = result.Note;
                    });
                    continue;
                }

                rebuilt = true;
                if (lap.LapTimeMs is { } old
                    && await db.TelemetryLaps.Where(l => l.Id == lap.Id).Select(l => l.LapTimeMs).FirstOrDefaultAsync(ct) != old)
                    goneTimes.Add(old);
                _store.Update(jobId, s => s.LapsProcessed++);
                await leaderboards.OnLapProcessedAsync(lap.Id);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Reprocess failed for session {SessionId} lap {Lap}", raw.Session.Id, lap.LapNumber);
                _store.Update(jobId, s =>
                {
                    s.LapsFailed++;
                    s.LastError = LapRebuilder.FailedNote;
                });
            }

            try { await Task.Delay(InterLapDelay, ct); } catch (OperationCanceledException) { break; }
        }

        if (!rebuilt) return;
        db.ChangeTracker.Clear();
        await aggregates.RecomputeAsync(raw.Session.Id, goneTimes, ct: ct);
    }
}
