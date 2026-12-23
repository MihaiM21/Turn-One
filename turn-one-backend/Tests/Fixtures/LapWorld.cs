using System.Threading.Channels;
using API.Services;
using Application.DTOs;
using Application.Interfaces;
using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using Infrastructure;
using Infrastructure.Services;
using Infrastructure.Services.Laps;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.Fixtures;

/// <summary>One driver, one session on a 4 km track, an in-memory database and raw archive.</summary>
public sealed class LapWorld
{
    public const float TrackLength = 4000f;

    public FakeTickRepository Ticks { get; } = new();
    public Guid UserId { get; } = Guid.NewGuid();
    public Guid SessionId { get; } = Guid.NewGuid();
    public ServiceProvider Services { get; }

    private readonly string _name = Guid.NewGuid().ToString();

    public LapWorld()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDbContext<TurnOneDbContext>(o => o.UseInMemoryDatabase(_name));
        services.AddSingleton<ITelemetryTickRepository>(Ticks);
        services.AddScoped<ILapProcessor, LapProcessor>();
        services.AddScoped<CatalogService>();
        services.AddScoped<SimLeaderboardService>();
        Register(services);
        Services = services.BuildServiceProvider();

        using var db = Db();
        db.Users.Add(new User { Id = UserId, Email = "t@t.t", Username = "tester", Password = "x", Plan = PlanType.PRO });
        db.TelemetrySessions.Add(new TelemetrySession
        {
            Id = SessionId, UserId = UserId, CarModel = "ferrari_296_gt3", Track = "Synth Ring", DriverName = "T",
            SessionType = "practice", Source = SimSource.Acc, TrackId = "synth", TrackLengthM = TrackLength, SectorCount = 3, SchemaVersion = 2,
        });
        db.SaveChanges();
    }

    private static void Register(IServiceCollection services)
    {
        services.AddScoped<LapRebuilder>();
        services.AddScoped<SessionAggregates>();
        services.AddScoped<ITelemetrySessionService, TelemetrySessionService>();
        services.AddScoped<AdminLapService>();
        services.AddScoped<LapRepairRunner>();
        services.AddSingleton<LapRepairJobStore>();
        services.AddSingleton(Channel.CreateUnbounded<LapRepairWork>());
    }

    public TurnOneDbContext Db() =>
        new(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(_name).Options);

    /// <summary>Ticks of one lap, placed <paramref name="atSeconds"/> into the recording.</summary>
    public static List<TickV2> Drive(int lap, int atSeconds, float speedScale = 1f) =>
        new SyntheticLap { LapNumber = lap, SpeedScale = speedScale, StartT = 1_758_100_000_000L + atSeconds * 1000L }.Generate();

    public void Record(IEnumerable<TickV2> ticks) => Ticks.Add(SessionId, ticks);

    public async Task<TelemetryLap> AddLapAsync(int number, Action<TelemetryLap>? with = null)
    {
        await using var db = Db();
        var lap = new TelemetryLap { Id = Guid.NewGuid(), SessionId = SessionId, LapNumber = number, ProcessingStatus = LapProcessingStatus.Failed };
        with?.Invoke(lap);
        db.TelemetryLaps.Add(lap);
        await db.SaveChangesAsync();
        return lap;
    }

    /// <summary>A lap as live ingestion leaves it: processed from its own ticks.</summary>
    public async Task<Guid> ProcessAsync(int number, IReadOnlyList<TickV2> ticks)
    {
        using var scope = Services.CreateScope();
        var result = await scope.ServiceProvider.GetRequiredService<ILapProcessor>().ProcessAsync(new LapJob
        {
            Track = new LapTrackContext { SessionId = SessionId, UserId = UserId, Source = SimSource.Acc, TrackId = "synth", TrackName = "Synth Ring", TrackLengthM = TrackLength, SectorCount = 3, CarId = "ferrari_296_gt3" },
            LapNumber = number,
            Ticks = ticks,
            LapStartedAt = DateTimeOffset.FromUnixTimeMilliseconds(ticks[0].T).UtcDateTime,
        });
        return result.LapId;
    }

    public async Task<TelemetryLap> LapAsync(int number)
    {
        await using var db = Db();
        return await db.TelemetryLaps.Include(l => l.Telemetry).Include(l => l.Corners).SingleAsync(l => l.LapNumber == number);
    }

    public T Service<T>() where T : notnull => Services.CreateScope().ServiceProvider.GetRequiredService<T>();

    public async Task<ReprocessStatusDto> ReprocessAsync(Action<ILapReprocessService>? enqueue = null)
    {
        var channel = Channel.CreateUnbounded<ReprocessJob>();
        var store = new LapReprocessJobStore();
        var service = new LapReprocessService(channel, store);
        Guid jobId = default;
        if (enqueue == null)
            jobId = service.Enqueue(new ReprocessRequestDto { SessionIds = new[] { SessionId }, OnlyLegacy = false, Force = true }, null);
        else
            enqueue(new Capture(service, id => jobId = id));

        var worker = new LapReprocessWorker(channel, store, Services.GetRequiredService<IServiceScopeFactory>(), NullLogger<LapReprocessWorker>.Instance, new global::Infrastructure.Services.Restore.MaintenanceGate());
        await worker.StartAsync(CancellationToken.None);
        var deadline = DateTime.UtcNow.AddSeconds(30);
        while (store.Get(jobId)!.State is not ("Completed" or "Failed") && DateTime.UtcNow < deadline) await Task.Delay(20);
        await worker.StopAsync(CancellationToken.None);
        return store.Get(jobId)!;
    }

    private sealed class Capture(ILapReprocessService inner, Action<Guid> captured) : ILapReprocessService
    {
        public Guid Enqueue(ReprocessRequestDto req, Guid? restrictToUser, int? lapNumber = null)
        {
            var id = inner.Enqueue(req, restrictToUser, lapNumber);
            captured(id);
            return id;
        }

        public ReprocessStatusDto? GetStatus(Guid jobId) => inner.GetStatus(jobId);
    }
}
