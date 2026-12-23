using System.Text.Json;
using System.Threading.Channels;
using API.Hubs;
using API.Services;
using Application.Interfaces;
using Domain.Enums;
using FluentAssertions;
using Infrastructure.Services;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Tests.Fixtures;

namespace Tests.API;

/// <summary>A <c>lap_complete</c> that arrives after its lap was processed and checked.</summary>
public class LateLapCompleteTests
{
    private sealed class SilentHub : IHubContext<SimTelemetryHub>, IHubClients, IClientProxy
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
        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }

    /// <summary>A live session now on lap 5, with lap 4 already processed and on the board.</summary>
    private static async Task<(LapWorld World, Func<string, string, Task> Send, Guid LapId)> LiveSessionAsync()
    {
        var world = new LapWorld();
        var ingestion = new TelemetryIngestionService(
            new SilentHub(),
            world.Services.GetRequiredService<IServiceScopeFactory>(),
            Channel.CreateUnbounded<TickItem>(),
            Channel.CreateUnbounded<LapJob>(),
            new LapBufferRegistry(new ConfigurationBuilder().Build()),
            NullLogger<TelemetryIngestionService>.Instance);
        Task Send(string type, string json) => ingestion.ProcessFrameAsync(world.UserId, PlanType.PRO, TelemetryMode.Normal,
            world.SessionId, type, JsonDocument.Parse(json).RootElement.Clone(), DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), 2);

        await Send("session_start", """{"source":"acc","trackId":"synth","trackName":"Synth Ring","car":{"id":"ferrari_296_gt3","name":"Car"},"sessionType":"practice"}""");
        await Send("tick", """{"lap":5,"lapDistM":10,"lapTimeMs":100,"speed":200}""");
        var lapId = await world.ProcessAsync(4, LapWorld.Drive(4, 0));
        await world.Service<SimLeaderboardService>().OnLapProcessedAsync(lapId);
        return (world, Send, lapId);
    }

    private const string Complete = """{"lap":4,"lapTimeMs":88000,"sectorsMs":[29000,30000,29000],"valid":false}""";

    [Fact]
    public async Task The_Leaderboard_Is_Checked_Again()
    {
        var (world, send, lapId) = await LiveSessionAsync();

        await send("lap_complete", Complete);

        await using var db = world.Db();
        var row = await db.LapValidations.SingleAsync(v => v.LapId == lapId);
        row.LapTimeMs.Should().Be(88_000);
        row.Eligible.Should().BeFalse();
        row.Reasons.Should().Contain("sim_invalid");
    }

    [Fact]
    public async Task A_Lap_Edited_By_Hand_Is_Not_Overwritten()
    {
        var (world, send, _) = await LiveSessionAsync();
        await using (var db = world.Db())
        {
            var lap = await db.TelemetryLaps.SingleAsync();
            (lap.LapTimeMs, lap.Sector1Ms, lap.Sector2Ms, lap.Sector3Ms, lap.IsValid, lap.EditedAt) = (99_000, 33_000, 33_000, 33_000, true, DateTime.UtcNow);
            await db.SaveChangesAsync();
        }

        await send("lap_complete", Complete);

        var after = await world.LapAsync(4);
        after.LapTimeMs.Should().Be(99_000);
        after.SectorsMs.Should().Equal(33_000, 33_000, 33_000);
        after.IsValid.Should().BeTrue();
    }
}
