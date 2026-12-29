using API.Hubs;
using Domain.Entities;
using Infrastructure;
using Infrastructure.Services.Backups;
using Infrastructure.Services.Restore;
using Microsoft.Extensions.Caching.Memory;
using Npgsql;

namespace API.Services;

/// <summary>Runs the accepted restores outside the request that asked for them.</summary>
public class RestoreWorker : BackgroundService
{
    private static readonly TimeSpan Retry = TimeSpan.FromSeconds(10);

    private readonly RestoreService _restores;
    private readonly ILogger<RestoreWorker> _logger;

    public RestoreWorker(RestoreService restores, ILogger<RestoreWorker> logger)
    {
        _restores = restores;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Not part of the start: InfluxDB may not answer.
        await Task.Yield();
        try
        {
            try { await _restores.CleanUpBucketsAsync(stoppingToken); }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogWarning("InfluxDB couldn't be checked for what a restore left behind: {Reason}", ex.Message);
            }

            while (!stoppingToken.IsCancellationRequested)
            {
                if (_restores.IsRawStuck)
                {
                    await _restores.RetryRawAsync(stoppingToken);
                    await Task.Delay(Retry, stoppingToken);
                    continue;
                }

                using var wait = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
                wait.CancelAfter(Retry);
                try
                {
                    if (!await _restores.Queue.WaitToReadAsync(wait.Token)) break;
                }
                catch (OperationCanceledException) when (!stoppingToken.IsCancellationRequested)
                {
                    continue;
                }
                while (_restores.Queue.TryRead(out var run))
                {
                    try { await _restores.RunAsync(run, stoppingToken); }
                    catch (Exception ex) { _logger.LogError(ex, "Restore {JobId} failed", run.Record.Job.Id); }
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }
}

public sealed class RestoreHost : IRestoreHost
{
    private readonly IServiceProvider _services;
    private readonly ILogger<RestoreHost> _logger;

    public RestoreHost(IServiceProvider services, ILogger<RestoreHost> logger)
    {
        _services = services;
        _logger = logger;
    }

    public async Task<User?> FindAdminAsync(Guid id, CancellationToken ct)
    {
        using var scope = _services.CreateScope();
        return await AdminKeeper.FindAsync(scope.ServiceProvider.GetRequiredService<TurnOneDbContext>(), id, ct);
    }

    public async Task UpgradeAsync(User admin, CancellationToken ct)
    {
        using (var scope = _services.CreateScope())
            DataUpgrade.Migrate(scope.ServiceProvider.GetRequiredService<TurnOneDbContext>(), _logger);
        await DataUpgrade.SeedAsync(_services, _logger);
        using (var scope = _services.CreateScope())
            await AdminKeeper.KeepAsync(scope.ServiceProvider.GetRequiredService<TurnOneDbContext>(), admin, ct);
    }

    public void Forget(bool dataReplaced)
    {
        NpgsqlConnection.ClearAllPools();
        (_services.GetRequiredService<IMemoryCache>() as MemoryCache)?.Clear();
        if (!dataReplaced) return;
        // Live sessions, laps waiting to be cut and viewers belong to rows that are gone.
        _services.GetRequiredService<TelemetryIngestionService>().Forget();
        SimTelemetryHub.Forget();
    }
}

public static class RestoreRegistration
{
    public static IServiceCollection AddRestore(this IServiceCollection services, IConfiguration config)
    {
        services.AddSingleton<MaintenanceGate>();
        services.AddSingleton(provider => new RestoreStore(provider.GetRequiredService<BackupStore>().Root));
        services.AddSingleton(_ => new RestoreOptions { InfluxOrg = config["InfluxDB:Org"] ?? "TurnOne" });
        services.AddSingleton<IRestoreDatabase>(provider =>
            new NpgsqlRestoreDatabase(provider.GetRequiredService<BackupOptions>().ConnectionString));
        services.AddSingleton<IInfluxBuckets>(provider => new HttpInfluxBuckets(
            provider.GetRequiredService<BackupOptions>(), provider.GetRequiredService<RestoreOptions>().InfluxOrg));
        services.AddSingleton<IRestoreHost, RestoreHost>();
        services.AddSingleton(provider => ActivatorUtilities.CreateInstance<RestoreService>(provider, TimeProvider.System));
        services.AddHostedService<RestoreWorker>();
        return services;
    }
}
