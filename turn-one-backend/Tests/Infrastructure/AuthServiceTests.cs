using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using FluentAssertions;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.Infrastructure;

/// <summary>Getting into an account: confirming the email, asking for the link again, and a new password.</summary>
public class AuthServiceTests
{
    private const string Email = "driver@example.com";
    private const string Password = "a-long-test-password";

    private sealed class Outbox : IEmailService
    {
        public List<string> Confirmations { get; } = new();
        public List<string> Resets { get; } = new();
        public Task SendEmailAsync(string toAddress, string subject, string body) => Task.CompletedTask;
        public Task SendPasswordResetEmailAsync(string toAddress, string resetLink) { Resets.Add(resetLink); return Task.CompletedTask; }
        public Task SendEmailConfirmationAsync(string toAddress, string confirmationLink) { Confirmations.Add(confirmationLink); return Task.CompletedTask; }
    }

    private sealed class NoGifts : IDailyGiftService
    {
        public Task<(bool Awarded, int Coins, int Experience)> ClaimDailyGiftAsync(Guid userId) => Task.FromResult((false, 0, 0));
        public Task<bool> CanClaimDailyGiftAsync(Guid userId) => Task.FromResult(false);
    }

    private static (AuthService auth, Outbox outbox, TurnOneDbContext db) Setup(string name)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["JWT:Key"] = "unit-test-signing-key-unit-test-signing-key-unit-test-signing-key",
            ["JWT:Issuer"] = "test",
            ["JWT:Audience"] = "test",
            ["AppSettings:BaseUrl"] = "https://site.test",
        }).Build();
        var db = new TurnOneDbContext(new DbContextOptionsBuilder<TurnOneDbContext>().UseInMemoryDatabase(name).Options);
        var outbox = new Outbox();
        return (new AuthService(db, config, new NoGifts(), outbox, NullLogger<AuthService>.Instance), outbox, db);
    }

    private static Task<AuthResponseDto> Join(AuthService auth) =>
        auth.Register(new RegisterDto { Email = Email, Username = "driver", Password = Password, ConfirmPassword = Password });

    private static Task<AuthResponseDto> SignIn(AuthService auth, string password = Password) =>
        auth.Login(new LoginDto { Email = Email, Password = password });

    private static string TokenIn(string link) => link.Split("token=")[1];

    /// <summary>Whatever the address: the first admin comes from the server's settings, others from an admin.</summary>
    [Theory]
    [InlineData("admin@t1f1.com")]
    [InlineData("driver@example.com")]
    public async Task Nobody_Becomes_An_Admin_By_Registering(string email)
    {
        var (auth, outbox, db) = Setup(nameof(Nobody_Becomes_An_Admin_By_Registering) + email);
        using var _ = db;

        var joined = await auth.Register(new RegisterDto { Email = email, Username = "driver", Password = Password, ConfirmPassword = Password });

        joined.EmailConfirmed.Should().BeFalse();
        outbox.Confirmations.Should().ContainSingle();
        var stored = await db.Users.SingleAsync();
        stored.Role.Should().Be(Role.USER);
        stored.IsEmailConfirmed.Should().BeFalse();
    }

    [Fact]
    public async Task An_Account_Opens_Once_Its_Email_Is_Confirmed()
    {
        var (auth, outbox, db) = Setup(nameof(An_Account_Opens_Once_Its_Email_Is_Confirmed));
        using var _ = db;
        (await Join(auth)).EmailConfirmed.Should().BeFalse();
        outbox.Confirmations.Should().ContainSingle().Which.Should().StartWith("https://site.test/auth/confirm-email?token=");

        (await SignIn(auth)).Success.Should().BeFalse();
        var token = TokenIn(outbox.Confirmations[0]);
        (await auth.ConfirmEmailAsync(token)).Should().BeTrue();
        (await SignIn(auth)).Success.Should().BeTrue();

        // A link works once.
        (await auth.ConfirmEmailAsync(token)).Should().BeFalse();
    }

    [Fact]
    public async Task Signing_In_Unconfirmed_Sends_The_Link_Again_And_It_Works()
    {
        var (auth, outbox, db) = Setup(nameof(Signing_In_Unconfirmed_Sends_The_Link_Again_And_It_Works));
        using var _ = db;
        await Join(auth);

        var answer = await SignIn(auth);
        answer.Message.Should().Contain("sent you the link again");
        outbox.Confirmations.Should().HaveCount(2);
        // The first email still works too.
        outbox.Confirmations[1].Should().Be(outbox.Confirmations[0]);

        // After a day the old link is dead and a new one is sent.
        var user = await db.Users.SingleAsync();
        user.EmailConfirmationTokenExpires = DateTime.UtcNow.AddMinutes(-1);
        await db.SaveChangesAsync();
        await SignIn(auth);
        outbox.Confirmations[2].Should().NotBe(outbox.Confirmations[0]);
        (await auth.ConfirmEmailAsync(TokenIn(outbox.Confirmations[2]))).Should().BeTrue();
    }

    [Fact]
    public async Task A_Wrong_Password_Sends_Nothing()
    {
        var (auth, outbox, db) = Setup(nameof(A_Wrong_Password_Sends_Nothing));
        using var _ = db;
        await Join(auth);
        (await SignIn(auth, "not-it")).Success.Should().BeFalse();
        outbox.Confirmations.Should().ContainSingle();
    }

    [Fact]
    public async Task A_Reset_Link_Changes_The_Password_Once()
    {
        var (auth, outbox, db) = Setup(nameof(A_Reset_Link_Changes_The_Password_Once));
        using var _ = db;
        await Join(auth);
        await auth.ConfirmEmailAsync(TokenIn(outbox.Confirmations[0]));

        await auth.RequestPasswordResetAsync(Email);
        var token = TokenIn(outbox.Resets.Should().ContainSingle().Subject);
        (await auth.ResetPasswordAsync(token, "another-test-password")).Should().BeTrue();
        (await auth.ResetPasswordAsync(token, "a-third-one")).Should().BeFalse();
        (await SignIn(auth)).Success.Should().BeFalse();
        (await SignIn(auth, "another-test-password")).Success.Should().BeTrue();
    }
}
