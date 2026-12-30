using System.IdentityModel.Tokens.Jwt;
using API.Security;
using Application.Interfaces;
using Domain.Entities;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;

namespace Tests.Infrastructure;

/// <summary>HCR-006 acceptance criteria: pairing, scope, rotation, reuse detection, revocation.</summary>
public class DeviceAuthServiceTests
{
    private DateTime _now = new(2026, 11, 6, 12, 0, 0, DateTimeKind.Utc);

    private static readonly IConfiguration Config = new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["JWT:Key"] = "unit-test-signing-key-unit-test-signing-key",
            ["JWT:Issuer"] = "test",
            ["JWT:Audience"] = "test",
        })
        .Build();

    private (DeviceAuthService svc, TurnOneDbContext db, User user) Setup(string name)
    {
        var db = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(name).Options);
        var user = new User { Id = Guid.NewGuid(), Email = "d@t.t", Username = "driver", Password = "x" };
        db.Users.Add(user);
        db.SaveChanges();
        return (new DeviceAuthService(db, Config, () => _now), db, user);
    }

    private async Task<DeviceTokens> PairAsync(DeviceAuthService svc, Guid userId)
    {
        var started = await svc.StartPairingAsync("DESKTOP-TEST", "windows", "1.2.0");
        (await svc.ApproveAsync(started.UserCode, userId)).Should().Be(ApproveResult.Approved);
        _now = _now.AddSeconds(6);
        var poll = await svc.PollAsync(started.DeviceCode);
        poll.Status.Should().Be(PollStatus.Approved);
        return poll.Tokens!;
    }

    private async Task<DeviceTokens> RenewAsync(DeviceAuthService svc, string deviceToken)
    {
        var result = await svc.RefreshAsync(deviceToken);
        result.Status.Should().Be(RefreshStatus.Renewed);
        return result.Tokens!;
    }

    private static async Task ShouldHaveEndedAsync(DeviceAuthService svc, string deviceToken)
    {
        var result = await svc.RefreshAsync(deviceToken);
        result.Should().Be(new RefreshResult(RefreshStatus.Ended));
    }

    /// <summary>The same server in a second request, which reads and then runs <paramref name="meanwhile"/> before it saves.</summary>
    private DeviceAuthService Overtaken(string name, Func<Task> meanwhile) =>
        new(new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>()
            .UseInMemoryDatabase(name).AddInterceptors(new BeforeFirstSave(meanwhile)).Options), Config, () => _now);

    private sealed class BeforeFirstSave(Func<Task> action) : SaveChangesInterceptor
    {
        private bool _done;

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (!_done)
            {
                _done = true;
                await action();
            }
            return result;
        }
    }

    [Fact]
    public async Task Full_Pairing_Flow_Issues_A_Link_Scoped_Token()
    {
        var (svc, db, user) = Setup(nameof(Full_Pairing_Flow_Issues_A_Link_Scoped_Token));
        using var _ = db;

        var started = await svc.StartPairingAsync("DESKTOP-TEST", "windows", "1.2.0");
        started.UserCode.Should().MatchRegex("^[A-Z0-9]{4}-[A-Z0-9]{4}$");

        (await svc.PollAsync(started.DeviceCode)).Status.Should().Be(PollStatus.Pending);

        // The website shows what is being approved.
        var pairing = await svc.FindPairingAsync(started.UserCode.ToLowerInvariant().Replace("-", ""));
        pairing!.DeviceName.Should().Be("DESKTOP-TEST");

        await svc.ApproveAsync(started.UserCode, user.Id);
        _now = _now.AddSeconds(6);
        var tokens = (await svc.PollAsync(started.DeviceCode)).Tokens!;

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(tokens.AccessToken);
        jwt.Claims.Should().Contain(c => c.Type == "Scope" && c.Value == "link");
        jwt.Claims.Should().Contain(c => c.Type == "DeviceId" && c.Value == tokens.DeviceId.ToString());
        (jwt.ValidTo - _now).Should().BeCloseTo(TimeSpan.FromMinutes(15), TimeSpan.FromSeconds(5));

        // The pairing can't be collected twice.
        (await svc.PollAsync(started.DeviceCode)).Status.Should().Be(PollStatus.Expired);
        (await svc.ListAsync(user.Id)).Should().ContainSingle(d => d.Name == "DESKTOP-TEST");
    }

    [Fact]
    public async Task Polling_Faster_Than_The_Interval_Is_Told_To_Slow_Down()
    {
        var (svc, db, _) = Setup(nameof(Polling_Faster_Than_The_Interval_Is_Told_To_Slow_Down));
        using var _ = db;
        var started = await svc.StartPairingAsync("PC", "windows", null);

        (await svc.PollAsync(started.DeviceCode)).Status.Should().Be(PollStatus.Pending);
        (await svc.PollAsync(started.DeviceCode)).Status.Should().Be(PollStatus.SlowDown);
    }

    [Fact]
    public async Task Expired_Pairing_Cannot_Be_Approved_Or_Collected()
    {
        var (svc, db, user) = Setup(nameof(Expired_Pairing_Cannot_Be_Approved_Or_Collected));
        using var _ = db;
        var started = await svc.StartPairingAsync("PC", "windows", null);
        _now = _now.AddMinutes(11);

        (await svc.ApproveAsync(started.UserCode, user.Id)).Should().Be(ApproveResult.NotFound);
        (await svc.PollAsync(started.DeviceCode)).Status.Should().Be(PollStatus.Expired);
    }

    [Fact]
    public async Task Refresh_Replaces_The_Device_Token_Every_Time()
    {
        var (svc, db, user) = Setup(nameof(Refresh_Replaces_The_Device_Token_Every_Time));
        using var _ = db;
        var tokens = await PairAsync(svc, user.Id);
        var seen = new HashSet<string> { tokens.DeviceToken };

        for (var i = 0; i < 3; i++)
        {
            _now = _now.AddMinutes(13);
            var next = await RenewAsync(svc, tokens.DeviceToken);
            next.DeviceId.Should().Be(tokens.DeviceId);
            next.AccessTokenExpiresAt.Should().Be(_now.AddMinutes(15));
            seen.Add(next.DeviceToken).Should().BeTrue();
            tokens = next;
        }

        (await svc.ListAsync(user.Id)).Should().ContainSingle(d => d.LastSeenAt == _now);
        db.DeviceRefreshTokens.Count(t => t.RevokedAt == null).Should().Be(1);
    }

    [Fact]
    public async Task A_Lost_Answer_Does_Not_End_The_Sign_In()
    {
        var (svc, db, user) = Setup(nameof(A_Lost_Answer_Does_Not_End_The_Sign_In));
        using var _ = db;
        var first = await PairAsync(svc, user.Id);

        await RenewAsync(svc, first.DeviceToken); // never reaches the PC
        _now = _now.AddSeconds(45);
        await RenewAsync(svc, first.DeviceToken); // nor does this one
        _now = _now.AddSeconds(45);
        var arrived = await RenewAsync(svc, first.DeviceToken);

        arrived.DeviceId.Should().Be(first.DeviceId);
        db.DeviceRefreshTokens.Count(t => t.RevokedAt == null).Should().Be(1);

        _now = _now.AddMinutes(13);
        await RenewAsync(svc, arrived.DeviceToken);
        (await svc.ListAsync(user.Id)).Should().ContainSingle();
    }

    [Fact]
    public async Task The_Replacement_Of_A_Lost_Answer_No_Longer_Works()
    {
        var (svc, db, user) = Setup(nameof(The_Replacement_Of_A_Lost_Answer_No_Longer_Works));
        using var _ = db;
        var first = await PairAsync(svc, user.Id);
        var lost = await RenewAsync(svc, first.DeviceToken);
        var arrived = await RenewAsync(svc, first.DeviceToken);

        await ShouldHaveEndedAsync(svc, lost.DeviceToken);
        await ShouldHaveEndedAsync(svc, arrived.DeviceToken);
        (await svc.ListAsync(user.Id)).Should().BeEmpty();
    }

    [Theory]
    [InlineData(120, true)]
    [InlineData(121, false)]
    public async Task A_Replaced_Token_Is_Accepted_For_Two_Minutes(int secondsLater, bool accepted)
    {
        var (svc, db, user) = Setup($"{nameof(A_Replaced_Token_Is_Accepted_For_Two_Minutes)}_{secondsLater}");
        using var _ = db;
        var first = await PairAsync(svc, user.Id);
        await RenewAsync(svc, first.DeviceToken);

        // Asking again half way through doesn't start the two minutes over.
        _now = _now.AddSeconds(60);
        var newest = await RenewAsync(svc, first.DeviceToken);
        _now = _now.AddSeconds(secondsLater - 60);

        if (accepted)
        {
            await RenewAsync(svc, first.DeviceToken);
            (await svc.ListAsync(user.Id)).Should().ContainSingle();
        }
        else
        {
            await ShouldHaveEndedAsync(svc, first.DeviceToken);
            await ShouldHaveEndedAsync(svc, newest.DeviceToken);
            (await svc.ListAsync(user.Id)).Should().BeEmpty();
        }
    }

    [Fact]
    public async Task Reuse_After_The_Replacement_Was_Used_Revokes_The_Device()
    {
        var (svc, db, user) = Setup(nameof(Reuse_After_The_Replacement_Was_Used_Revokes_The_Device));
        using var _ = db;
        var first = await PairAsync(svc, user.Id);
        var second = await RenewAsync(svc, first.DeviceToken);
        _now = _now.AddSeconds(5);
        var third = await RenewAsync(svc, second.DeviceToken);
        _now = _now.AddSeconds(5);

        await ShouldHaveEndedAsync(svc, first.DeviceToken);
        await ShouldHaveEndedAsync(svc, third.DeviceToken);
        (await svc.ListAsync(user.Id)).Should().BeEmpty();
    }

    [Fact]
    public async Task Of_Two_Renewals_At_Once_Only_One_Gets_Tokens()
    {
        const string name = nameof(Of_Two_Renewals_At_Once_Only_One_Gets_Tokens);
        var (svc, db, user) = Setup(name);
        using var _ = db;
        var first = await PairAsync(svc, user.Id);

        DeviceTokens winner = null!;
        var late = Overtaken(name, async () => winner = await RenewAsync(svc, first.DeviceToken));
        (await late.RefreshAsync(first.DeviceToken)).Should().Be(new RefreshResult(RefreshStatus.TryAgain));

        // The tokens that were handed out stay good.
        _now = _now.AddMinutes(13);
        await RenewAsync(svc, winner.DeviceToken);
        (await svc.ListAsync(user.Id)).Should().ContainSingle();
    }

    [Fact]
    public async Task Of_Two_Repeats_At_Once_Only_One_Gets_Tokens()
    {
        const string name = nameof(Of_Two_Repeats_At_Once_Only_One_Gets_Tokens);
        var (svc, db, user) = Setup(name);
        using var _ = db;
        var first = await PairAsync(svc, user.Id);
        await RenewAsync(svc, first.DeviceToken); // never reaches the PC

        DeviceTokens winner = null!;
        var late = Overtaken(name, async () => winner = await RenewAsync(svc, first.DeviceToken));
        (await late.RefreshAsync(first.DeviceToken)).Should().Be(new RefreshResult(RefreshStatus.TryAgain));

        _now = _now.AddMinutes(13);
        await RenewAsync(svc, winner.DeviceToken);
    }

    [Fact]
    public async Task A_Repeat_Overtaken_Between_Its_Two_Reads_Does_Not_Revoke_The_Device()
    {
        const string name = nameof(A_Repeat_Overtaken_Between_Its_Two_Reads_Does_Not_Revoke_The_Device);
        var (svc, db, user) = Setup(name);
        using var _ = db;
        var first = await PairAsync(svc, user.Id);
        await RenewAsync(svc, first.DeviceToken); // never reaches the PC

        // The clock is read after the presented token and before its replacement.
        DeviceTokens? winner = null;
        var late = new DeviceAuthService(
            new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(name).Options), Config, () =>
            {
                winner ??= RenewAsync(svc, first.DeviceToken).GetAwaiter().GetResult();
                return _now;
            });
        (await late.RefreshAsync(first.DeviceToken)).Should().Be(new RefreshResult(RefreshStatus.TryAgain));

        _now = _now.AddMinutes(13);
        await RenewAsync(svc, winner!.DeviceToken);
        (await svc.ListAsync(user.Id)).Should().ContainSingle();
    }

    [Fact]
    public async Task A_Repeat_Does_Not_Win_Over_The_Replacement_Being_Used()
    {
        const string name = nameof(A_Repeat_Does_Not_Win_Over_The_Replacement_Being_Used);
        var (svc, db, user) = Setup(name);
        using var _ = db;
        var first = await PairAsync(svc, user.Id);
        var second = await RenewAsync(svc, first.DeviceToken);

        var late = Overtaken(name, () => RenewAsync(svc, second.DeviceToken));
        (await late.RefreshAsync(first.DeviceToken)).Should().Be(new RefreshResult(RefreshStatus.TryAgain));

        // Asking again finds the replacement used.
        await ShouldHaveEndedAsync(svc, first.DeviceToken);
        (await svc.ListAsync(user.Id)).Should().BeEmpty();
    }

    [Fact]
    public async Task Revoking_During_A_Renewal_Ends_The_New_Token_Too()
    {
        const string name = nameof(Revoking_During_A_Renewal_Ends_The_New_Token_Too);
        var (svc, db, user) = Setup(name);
        using var _ = db;
        var first = await PairAsync(svc, user.Id);

        DeviceTokens renewed = null!;
        var revoking = Overtaken(name, async () => renewed = await RenewAsync(svc, first.DeviceToken));
        (await revoking.RevokeAsync(first.DeviceId, user.Id)).Should().BeTrue();

        db.ChangeTracker.Clear();
        db.DeviceRefreshTokens.Count(t => t.RevokedAt == null).Should().Be(0);
        await ShouldHaveEndedAsync(svc, renewed.DeviceToken);
    }

    [Fact]
    public async Task Revoked_Device_Cannot_Refresh_And_Others_Cannot_Revoke_It()
    {
        var (svc, db, user) = Setup(nameof(Revoked_Device_Cannot_Refresh_And_Others_Cannot_Revoke_It));
        using var _ = db;
        var tokens = await PairAsync(svc, user.Id);

        (await svc.RevokeAsync(tokens.DeviceId, Guid.NewGuid())).Should().BeFalse();
        (await svc.RevokeAsync(tokens.DeviceId, user.Id)).Should().BeTrue();
        await ShouldHaveEndedAsync(svc, tokens.DeviceToken);
    }

    [Fact]
    public async Task Expired_Device_Token_Is_Rejected()
    {
        var (svc, db, user) = Setup(nameof(Expired_Device_Token_Is_Rejected));
        using var _ = db;
        var tokens = await PairAsync(svc, user.Id);
        _now = _now.AddDays(181);

        await ShouldHaveEndedAsync(svc, tokens.DeviceToken);
    }

    [Theory]
    [InlineData("/api/simracing/uploads/laps", true)]
    [InlineData("/api/ws/telemetry", true)]
    [InlineData("/api/auth/me", true)]
    [InlineData("/api/telemetry/sessions/me", true)]
    [InlineData("/api/users/me", false)]
    [InlineData("/api/subscription/upgrade", false)]
    [InlineData("/api/admin/users", false)]
    [InlineData("/api/devices", false)]
    public void Link_Scope_Is_Limited_To_Link_Endpoints(string path, bool allowed)
    {
        TokenScopes.IsAllowedPath(TokenScopes.Link, new PathString(path)).Should().Be(allowed);
    }

    [Theory]
    [InlineData("k7qf2m9d", "K7QF-2M9D")]
    [InlineData(" K7QF-2M9D ", "K7QF-2M9D")]
    [InlineData("K7QF", null)]
    [InlineData("", null)]
    public void User_Codes_Are_Normalized(string input, string? expected)
    {
        DeviceAuthService.NormalizeUserCode(input).Should().Be(expected);
    }
}
