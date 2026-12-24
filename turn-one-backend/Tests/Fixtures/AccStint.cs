using System.Text.Json;
using System.Threading.Channels;
using API.Hubs;
using API.Services;
using Application.Interfaces;
using Application.Telemetry;
using Domain.Enums;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.Fixtures;

/// <summary>
/// A stint in ACC as Link sends it. The track's spline begins <see cref="LineToSplineM"/> after the timing line,
/// so the distance jumps back to 0 a moment into each lap, and the lap counter can move a tick after the clock.
/// </summary>
public sealed class AccStint
{
    public const float LineToSplineM = 90f;
    private const float Length = LapWorld.TrackLength;

    public LapWorld World { get; } = new();
    public Channel<LapJob> Jobs { get; } = Channel.CreateUnbounded<LapJob>();
    public Channel<TickItem> Archive { get; } = Channel.CreateUnbounded<TickItem>();
    /// <summary>Distances as the live page got them.</summary>
    public List<float> Watched { get; } = new();

    private readonly TelemetryIngestionService _ingestion;
    private long _now = 1_758_100_000_000L;

    public AccStint() =>
        _ingestion = new TelemetryIngestionService(
            new Listener(this), World.Services.GetRequiredService<IServiceScopeFactory>(), Archive, Jobs,
            new LapBufferRegistry(new ConfigurationBuilder().Build()), NullLogger<TelemetryIngestionService>.Instance);

    public Task StartAsync(float? trackLengthM = Length) => SendAsync("session_start", new
    {
        source = "acc", trackId = "synth", trackName = "Synth Ring", trackLengthM, sectorCount = 3,
        car = new { id = "ferrari_296_gt3", name = "ferrari_296_gt3" }, sessionType = "practice", driver = "T", tickRateHz = 20
    });

    /// <summary>The ticks of a lap as ACC words them.</summary>
    public static List<TickV2> Lap(int number, float speedScale = 1f)
    {
        var ticks = new SyntheticLap { LapNumber = number, SpeedScale = speedScale }.Generate();
        ticks.RemoveAt(ticks.Count - 1); // the one exactly on the line, which no sim sends
        ticks[0].V[TickLayout.LapTimeMs] = 1; // ACC never says 0 at speed
        foreach (var t in ticks) t.V[TickLayout.LapDistM] = (t.LapDistM + Length - LineToSplineM) % Length;
        return ticks;
    }

    /// <param name="lateTicks">How many ticks still carry the number of the lap before.</param>
    /// <param name="until">Where the recording stops, as a fraction of the lap.</param>
    public async Task DriveAsync(int number, float speedScale = 1f, int lateTicks = 0, float until = 1f)
    {
        var ticks = Lap(number, speedScale);
        for (var i = 0; i < Math.Min(lateTicks, ticks.Count); i++) ticks[i].V[TickLayout.Lap] = number - 1;
        await SendTicksAsync(ticks.Take((int)(ticks.Count * until)));
    }

    public async Task SendTicksAsync(IEnumerable<TickV2> ticks)
    {
        foreach (var t in ticks)
            await SendAsync("tick", new
            {
                lap = t.Lap, lapTimeMs = t.LapTimeMs, lapDistM = t.LapDistM, speed = t.Speed, throttle = t.Throttle, brake = t.Brake,
                gLat = t[TickLayout.GLat], gear = t[TickLayout.Gear], sector = t[TickLayout.Sector], valid = true, pit = t.Pit,
                posX = t[TickLayout.PosX], posY = t[TickLayout.PosY], heading = t[TickLayout.Heading]
            }, 50);
    }

    public Task LapCompleteAsync(int number, int lapTimeMs, bool valid = true) =>
        SendAsync("lap_complete", new { lap = number, lapTimeMs, valid });

    /// <summary>What Link sends when the game is gone.</summary>
    public Task EndAsync(int laps = 0) => SendAsync("session_end", new { lapsCompleted = laps, bestLapMs = 0 });

    /// <summary>The laps handed to the processor, processed the way the worker does it.</summary>
    public async Task<List<LapJob>> ProcessAsync()
    {
        var jobs = new List<LapJob>();
        while (Jobs.Reader.TryRead(out var job))
        {
            jobs.Add(job);
            await World.Service<ILapProcessor>().ProcessAsync(job);
        }
        return jobs;
    }

    private async Task SendAsync(string type, object data, int afterMs = 0)
    {
        _now += afterMs;
        await _ingestion.ProcessFrameAsync(World.UserId, PlanType.PRO, TelemetryMode.Normal, World.SessionId, type,
            JsonSerializer.SerializeToElement(data), _now, 2);
    }

    private sealed class Listener(AccStint stint) : IHubContext<SimTelemetryHub>, IHubClients, IClientProxy
    {
        public IHubClients Clients => this;
        public IGroupManager Groups => null!;
        public IClientProxy All => this;
        public IClientProxy AllExcept(IReadOnlyList<string> excludedConnectionIds) => this;
        public IClientProxy Client(string connectionId) => this;
        IClientProxy IHubClients<IClientProxy>.Clients(IReadOnlyList<string> connectionIds) => this;
        public IClientProxy Group(string groupName) => this;
        public IClientProxy GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => this;
        IClientProxy IHubClients<IClientProxy>.Groups(IReadOnlyList<string> groupNames) => this;
        public IClientProxy User(string userId) => this;
        public IClientProxy Users(IReadOnlyList<string> userIds) => this;

        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default)
        {
            if (method == "ReceiveTelemetry" && args[0] is "tick" && ((JsonElement)args[1]!).TryGetProperty("lapDistM", out var distance)) stint.Watched.Add(distance.GetSingle());
            return Task.CompletedTask;
        }
    }
}
