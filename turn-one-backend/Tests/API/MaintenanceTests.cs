using System.Text.Json;
using API.Controllers;
using API.Middleware;
using FluentAssertions;
using Infrastructure.Services.Restore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;

namespace Tests.API;

public class MaintenanceTests
{
    private readonly MaintenanceGate _gate = new();

    private async Task<(DefaultHttpContext Context, bool Reached)> Send(string path, string method = "GET")
    {
        var context = new DefaultHttpContext();
        context.Request.Path = path;
        context.Request.Method = method;
        context.Request.Headers.Authorization = "Bearer token";
        context.Response.Body = new MemoryStream();
        var reached = false;
        await new MaintenanceMiddleware(_ => { reached = true; return Task.CompletedTask; }, _gate).InvokeAsync(context);
        return (context, reached);
    }

    [Theory]
    [InlineData("/api/auth/login", "POST")]
    [InlineData("/api/ws/telemetry", "GET")]
    [InlineData("/api/hubs/simtelemetry/negotiate", "POST")]
    [InlineData("/uploads/a.png", "GET")]
    [InlineData("/health/metrics", "GET")]
    [InlineData("/api/admin/backups/restores/latest", "GET")]
    [InlineData("/api/admin/backups/restores/abc", "POST")]
    public async Task While_Closed_Everything_Else_Is_Turned_Away(string path, string method)
    {
        _gate.Close();

        var (context, reached) = await Send(path, method);

        reached.Should().BeFalse();
        context.Response.StatusCode.Should().Be(503);
        context.Response.Headers.RetryAfter.ToString().Should().Be("30");
        context.Response.Body.Position = 0;
        var body = await JsonSerializer.DeserializeAsync<Dictionary<string, string>>(context.Response.Body);
        body!["code"].Should().Be("maintenance");
        body["message"].Should().NotBeEmpty();
    }

    [Theory]
    [InlineData("/health")]
    [InlineData("/health/live")]
    [InlineData("/Health/Ready/")]
    public async Task Health_Checks_Get_Through(string path)
    {
        _gate.Close();
        (await Send(path)).Reached.Should().BeTrue();
    }

    [Fact]
    public async Task The_Restore_Status_Gets_Through_Without_Its_Token()
    {
        _gate.Close();

        var (context, reached) = await Send("/api/admin/backups/restores/0123456789abcdef0123456789abcdef");

        reached.Should().BeTrue();
        context.Request.Headers.ContainsKey("Authorization").Should().BeFalse();
    }

    [Fact]
    public void Only_The_Status_Is_Anonymous()
    {
        var methods = typeof(AdminRestoreController).GetMethods().Where(m => m.DeclaringType == typeof(AdminRestoreController));
        methods.Where(m => m.GetCustomAttributes(typeof(AllowAnonymousAttribute), false).Length > 0)
            .Select(m => m.Name).Should().Equal("Status");
        typeof(AdminRestoreController).GetCustomAttributes(typeof(AuthorizeAttribute), false)
            .Cast<AuthorizeAttribute>().Single().Roles.Should().Be("ADMIN");
    }

    [Fact]
    public async Task Closing_Waits_For_Requests_Cuts_Sockets_And_Holds_Back_Work()
    {
        var aborted = new List<string>();
        MaintenanceGate.Request socket = null!, quick = null!;
        socket = _gate.TryEnterRequest(() => { aborted.Add("socket"); socket.Dispose(); }, isLongLived: true)!;
        quick = _gate.TryEnterRequest(() => aborted.Add("quick"), isLongLived: false)!;
        var work = await _gate.EnterWorkAsync(default);

        var closing = _gate.CloseAsync(TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(5), default);
        aborted.Should().Equal("socket");
        _gate.TryEnterRequest(() => { }, false).Should().BeNull();
        quick.Dispose();
        closing.IsCompleted.Should().BeFalse();
        var waiting = _gate.EnterWorkAsync(default);
        work.Dispose();
        (await closing).Should().BeTrue();
        waiting.IsCompleted.Should().BeFalse();
        aborted.Should().Equal("socket");

        _gate.Open(dataReplaced: true);
        using var after = await waiting.WaitAsync(TimeSpan.FromSeconds(5));
        _gate.Generation.Should().Be(1);
    }

    [Fact]
    public async Task A_Request_That_Does_Not_End_Is_Cut()
    {
        MaintenanceGate.Request slow = null!;
        slow = _gate.TryEnterRequest(() => slow.Dispose(), isLongLived: false)!;

        (await _gate.CloseAsync(TimeSpan.FromMilliseconds(100), TimeSpan.FromSeconds(1), default)).Should().BeTrue();

        slow.WasAborted.Should().BeTrue();
    }
}
