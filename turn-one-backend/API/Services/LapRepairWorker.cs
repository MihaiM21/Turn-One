using System.Threading.Channels;
using Infrastructure.Services.Laps;
using Infrastructure.Services.Restore;

namespace API.Services;

/// <summary>Runs admin repair jobs apart from the live lap queue, so they never hold it up.</summary>
public class LapRepairWorker : BackgroundService
{
    private readonly Channel<LapRepairWork> _channel;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly LapRepairJobStore _store;
    private readonly MaintenanceGate _gate;

    public LapRepairWorker(
        Channel<LapRepairWork> channel, IServiceScopeFactory scopeFactory, LapRepairJobStore store, MaintenanceGate gate)
    {
        _channel = channel;
        _scopeFactory = scopeFactory;
        _store = store;
        _gate = gate;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var work in _channel.Reader.ReadAllAsync(stoppingToken))
        {
            var generation = _gate.Generation;
            using var entered = await _gate.EnterWorkAsync(stoppingToken);
            if (generation != _gate.Generation)
            {
                _store.Update(work.JobId, j =>
                {
                    j.State = "failed";
                    j.FinishedAt = DateTime.UtcNow;
                    j.Problem = "A restore replaced the data this repair was for.";
                });
                continue;
            }

            // A repair can take long; closing Turn One stops it between laps.
            using var stop = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, _gate.Closing);
            using var scope = _scopeFactory.CreateScope();
            await scope.ServiceProvider.GetRequiredService<LapRepairRunner>().RunAsync(work, stop.Token);
        }
    }
}
