using Application.Interfaces;
using Application.Telemetry;
using Domain.Enums;
using Domain.Telemetry;

namespace Tests.Fixtures;

/// <summary>The raw archive in memory: protocol-v2 ticks per session, read back the way InfluxDB would.</summary>
public sealed class FakeTickRepository : ITelemetryTickRepository
{
    private readonly Dictionary<Guid, List<RawTick>> _sessions = new();

    public bool Down { get; set; }

    public void Clear() => _sessions.Clear();

    public void Add(Guid sessionId, IEnumerable<TickV2> ticks)
    {
        if (!_sessions.TryGetValue(sessionId, out var list)) _sessions[sessionId] = list = new();
        foreach (var t in ticks)
        {
            var raw = new RawTick { Time = DateTimeOffset.FromUnixTimeMilliseconds(t.T).UtcDateTime, MsgType = ChannelRegistry.Tick };
            for (var i = 0; i < TickLayout.Count; i++)
                if (!float.IsNaN(t.V[i])) raw.Fields[TickLayout.Keys[i]] = t.V[i];
            list.Add(raw);
        }
    }

    private void Ask()
    {
        if (Down) throw new HttpRequestException("connection refused");
    }

    private IEnumerable<RawTick> Of(Guid sessionId) =>
        _sessions.TryGetValue(sessionId, out var list) ? list.OrderBy(t => t.Time) : Enumerable.Empty<RawTick>();

    public Task<List<RawTick>> GetLapTicksRawAsync(Guid sessionId, DateTime from, DateTime to)
    {
        Ask();
        return Task.FromResult(Of(sessionId).Where(t => t.Time >= from && t.Time < to).ToList());
    }

    public Task<List<V2LapBounds>> GetV2LapBoundsAsync(Guid sessionId)
    {
        Ask();
        return Task.FromResult(Of(sessionId).GroupBy(t => (int)t.Fields[ChannelRegistry.Lap]).OrderBy(g => g.Key)
            .Select(g => new V2LapBounds(g.Key, g.Min(t => t.Time), g.Max(t => t.Time))).ToList());
    }

    public Task<(DateTime? start, DateTime? end)> GetLapBoundsAsync(PlanType planType, Guid sessionId, int lapNumber)
    {
        Ask();
        return Task.FromResult<(DateTime?, DateTime?)>((null, null));
    }

    public Task<(DateTime? start, DateTime? end)> GetLapBoundsForRebuildAsync(PlanType planType, Guid sessionId, int lapNumber) =>
        GetLapBoundsAsync(planType, sessionId, lapNumber);

    public TimeSpan? PingedWith { get; private set; }

    public Task<bool> PingAsync(TimeSpan timeout)
    {
        PingedWith = timeout;
        return Task.FromResult(!Down);
    }

    public Task DeleteSessionAsync(Guid sessionId)
    {
        Ask();
        _sessions.Remove(sessionId);
        return Task.CompletedTask;
    }

    public bool Has(Guid sessionId) => _sessions.ContainsKey(sessionId);

    public Task BatchWriteTicksAsync(IEnumerable<TickRecord> ticks) => Task.CompletedTask;
    public Task<List<ChartPoint>> GetSessionPhysicsChartAsync(PlanType planType, Guid sessionId) => Task.FromResult(new List<ChartPoint>());
    public Task<MultiChannelChart> GetSessionChannelsAsync(PlanType planType, Guid sessionId, IReadOnlyCollection<string> channels, DateTime? from = null, DateTime? to = null) =>
        Task.FromResult(new MultiChannelChart());
}
