using Application.Interfaces;
using Infrastructure;
using Infrastructure.Services;
using Infrastructure.Services.Restore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace Tests.Fixtures;

/// <summary>What signing in needs, without a mail server or gifts.</summary>
public static class Accounts
{
    public static readonly IConfiguration Config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["JWT:Key"] = "unit-test-signing-key-unit-test-signing-key-unit-test-signing-key",
        ["JWT:Issuer"] = "test",
        ["JWT:Audience"] = "test",
        ["AppSettings:BaseUrl"] = "https://site.test",
    }).Build();

    public static AuthService Auth(TurnOneDbContext db) => new(db, Config, new NoGifts(), new NoMail(), NullLogger<AuthService>.Instance);

    /// <summary>A folder that isn't there: nothing was ever restored.</summary>
    public static RestoreStore NoRestores() => new(Path.Combine(Path.GetTempPath(), "t1-no-restores-" + Guid.NewGuid()));

    private sealed class NoGifts : IDailyGiftService
    {
        public Task<(bool Awarded, int Coins, int Experience)> ClaimDailyGiftAsync(Guid userId) => Task.FromResult((false, 0, 0));
        public Task<bool> CanClaimDailyGiftAsync(Guid userId) => Task.FromResult(false);
    }

    private sealed class NoMail : IEmailService
    {
        public Task SendEmailAsync(string toAddress, string subject, string body) => Task.CompletedTask;
        public Task SendPasswordResetEmailAsync(string toAddress, string resetLink) => Task.CompletedTask;
        public Task SendEmailConfirmationAsync(string toAddress, string confirmationLink) => Task.CompletedTask;
    }
}
