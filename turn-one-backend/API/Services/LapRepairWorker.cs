using System.Threading.Channels;
using Infrastructure.Services.Laps;

namespace API.Services;

/// <summary>Runs admin repair jobs apart from the live lap queue, so they never hold it up.</summary>
public class LapRepairWorker : BackgroundService
{
    private readonly Channel<LapRepairWork> _channel;
    private readonly IServiceScopeFactory _scopeFactory;

    public LapRepairWorker(Channel<LapRepairWork> channel, IServiceScopeFactory scopeFactory)
    {
        _channel = channel;
        _scopeFactory = scopeFactory;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var work in _channel.Reader.ReadAllAsync(stoppingToken))
        {
            using var scope = _scopeFactory.CreateScope();
            await scope.ServiceProvider.GetRequiredService<LapRepairRunner>().RunAsync(work, stoppingToken);
        }
    }
}
