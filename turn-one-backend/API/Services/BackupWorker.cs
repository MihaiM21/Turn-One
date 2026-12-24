using Application.Interfaces;
using Infrastructure.Services.Backups;

namespace API.Services;

/// <summary>Makes the queued backups outside the request that asked for them.</summary>
public class BackupWorker : BackgroundService
{
    private readonly BackupService _backups;
    private readonly BackupUploads _uploads;
    private readonly ILogger<BackupWorker> _logger;

    public BackupWorker(BackupService backups, BackupUploads uploads, ILogger<BackupWorker> logger)
    {
        _backups = backups;
        _uploads = uploads;
        _logger = logger;
    }

    public override Task StartAsync(CancellationToken cancellationToken)
    {
        // Before the server listens, so no request can start one while this cleans up.
        try
        {
            _backups.RecoverInterrupted();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "The backup folder could not be prepared");
        }
        return base.StartAsync(cancellationToken);
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken) =>
        Task.WhenAll(MakeQueuedAsync(stoppingToken), ExpireUploadsAsync(stoppingToken));

    private async Task ExpireUploadsAsync(CancellationToken stoppingToken)
    {
        using var hourly = new PeriodicTimer(TimeSpan.FromHours(1));
        try
        {
            while (await hourly.WaitForNextTickAsync(stoppingToken))
            {
                try { _uploads.Sweep(); }
                catch (Exception ex) { _logger.LogWarning(ex, "An old upload could not be removed"); }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }

    private async Task MakeQueuedAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var id in _backups.Queue.ReadAllAsync(stoppingToken))
            {
                try
                {
                    await _backups.RunAsync(id, stoppingToken);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Backup {BackupId} failed", id);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
    }
}

public static class BackupRegistration
{
    public static IServiceCollection AddBackups(this IServiceCollection services, IConfiguration config, IWebHostEnvironment environment)
    {
        services.AddSingleton(provider => Options(config, environment, provider.GetRequiredService<ILogger<BackupWorker>>()));
        services.AddSingleton<BackupStore>();
        services.AddSingleton<IToolRunner, ProcessToolRunner>();
        services.AddSingleton<IPostgresSource, NpgsqlPostgresSource>();
        services.AddSingleton<IInfluxHealth, HttpInfluxHealth>();
        services.AddSingleton<IPostgresSources, NpgsqlPostgresSources>();
        services.AddSingleton<IInfluxSources, HttpInfluxSources>();
        services.AddSingleton(provider => ActivatorUtilities.CreateInstance<PostgresTools>(provider, TimeProvider.System));
        services.AddSingleton<IPostgresTools>(provider => provider.GetRequiredService<PostgresTools>());
        services.AddSingleton<DumpCheck>();
        services.AddSingleton(provider => ActivatorUtilities.CreateInstance<BackupUploads>(provider, TimeProvider.System));
        services.AddSingleton(_ => new BackupTickets(TimeProvider.System));
        services.AddSingleton(provider => ActivatorUtilities.CreateInstance<BackupService>(provider, TimeProvider.System));
        services.AddSingleton<IBackupsForRestore>(provider => provider.GetRequiredService<BackupService>());
        services.AddHostedService<BackupWorker>();
        return services;
    }

    public static BackupOptions Options(IConfiguration config, IWebHostEnvironment environment, ILogger logger)
    {
        var webRoot = Path.GetFullPath(string.IsNullOrEmpty(environment.WebRootPath)
            ? Path.Combine(environment.ContentRootPath, "wwwroot")
            : environment.WebRootPath);
        var fallback = Path.Combine(environment.ContentRootPath, "backups");

        var directory = config["Backup:Directory"];
        directory = string.IsNullOrWhiteSpace(directory)
            ? fallback
            : Path.GetFullPath(directory, environment.ContentRootPath);

        // Anything under wwwroot is served to whoever asks.
        var fromWebRoot = Path.GetRelativePath(webRoot, directory);
        if (fromWebRoot != ".." && !fromWebRoot.StartsWith(".." + Path.DirectorySeparatorChar) && !Path.IsPathRooted(fromWebRoot))
        {
            logger.LogError("Backup:Directory is inside wwwroot and was ignored; backups go to {Directory}", fallback);
            directory = fallback;
        }

        return new BackupOptions
        {
            Directory = directory,
            UploadsDirectory = Path.Combine(webRoot, "uploads"),
            Keep = int.TryParse(config["Backup:Keep"], out var keep) ? Math.Max(1, keep) : BackupOptions.DefaultKeep,
            PartTimeout = TimeSpan.FromMinutes(
                int.TryParse(config["Backup:PartTimeoutMinutes"], out var minutes) && minutes > 0 ? Math.Min(minutes, 7 * 24 * 60) : 120),
            PgDumpPath = config["Backup:PgDumpPath"] is { Length: > 0 } pgDump ? pgDump : "pg_dump",
            PgToolsDirectories = (config["Backup:PgToolsDirectories"] ?? "")
                .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            InfluxPath = config["Backup:InfluxPath"] is { Length: > 0 } influx ? influx : "influx",
            ConnectionString = config.GetConnectionString("DefaultConnection") ?? "",
            InfluxUrl = config["InfluxDB:Url"] ?? "http://localhost:8086",
            InfluxToken = config["InfluxDB:Token"] ?? "",
        };
    }
}
