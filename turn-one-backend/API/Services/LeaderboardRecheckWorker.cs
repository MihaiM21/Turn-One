using Application.Telemetry;
using Infrastructure;
using Infrastructure.Services;
using Infrastructure.Services.Restore;
using Microsoft.EntityFrameworkCore;

namespace API.Services;

/// <summary>
/// After a deploy with a stricter <see cref="LapValidator"/>, checks the laps still ranked by an older one,
/// so what no longer passes leaves the boards without anybody asking. Rows that don't rank are left for a repair.
/// </summary>
public class LeaderboardRecheckWorker : BackgroundService
{
    private const int BatchSize = 100;
    private static readonly TimeSpan BetweenBatches = TimeSpan.FromMilliseconds(200);

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<LeaderboardRecheckWorker> _logger;
    private readonly MaintenanceGate _gate;

    public LeaderboardRecheckWorker(IServiceScopeFactory scopeFactory, ILogger<LeaderboardRecheckWorker> logger, MaintenanceGate gate)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
        _gate = gate;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Not part of the start: the host goes on while this runs.
        await Task.Yield();
        var generation = _gate.Generation;
        try
        {
            List<Guid> lapIds;
            using (await _gate.EnterWorkAsync(stoppingToken))
            using (var scope = _scopeFactory.CreateScope())
            {
                lapIds = await scope.ServiceProvider.GetRequiredService<TurnOneDbContext>().LapValidations
                    .Where(v => v.Eligible && v.ValidatorVersion < LapValidator.Version)
                    .Select(v => v.LapId)
                    .ToListAsync(stoppingToken);
            }
            if (lapIds.Count == 0) return;
            _logger.LogInformation("Checking {Count} ranked laps again with validator {Version}", lapIds.Count, LapValidator.Version);

            var failed = 0;
            foreach (var batch in lapIds.Chunk(BatchSize))
            {
                foreach (var lapId in batch)
                {
                    stoppingToken.ThrowIfCancellationRequested();
                    try
                    {
                        using var work = await _gate.EnterWorkAsync(stoppingToken);
                        // The laps in the list are of data that was replaced; the next start checks the new ones.
                        if (generation != _gate.Generation) return;
                        // A scope per lap: one that fails leaves nothing behind for the next.
                        using var scope = _scopeFactory.CreateScope();
                        await scope.ServiceProvider.GetRequiredService<SimLeaderboardService>().OnLapProcessedAsync(lapId);
                    }
                    catch (Exception ex)
                    {
                        // It keeps its old version, so the next start tries it again.
                        failed++;
                        _logger.LogError(ex, "Leaderboard re-check failed for lap {LapId}", lapId);
                    }
                }
                await Task.Delay(BetweenBatches, stoppingToken);
            }
            _logger.LogInformation("Leaderboard re-check done: {Count} laps, {Failed} failed", lapIds.Count, failed);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Leaderboard re-check stopped");
        }
    }
}
