using System.Security.Claims;
using Domain.Enums;
using Infrastructure;
using Infrastructure.Services;
using Infrastructure.Services.Restore;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace API.Security;

/// <summary>What a request has to know about the account it comes from.</summary>
public sealed record AccountState(PlanType Plan, Role Role, int SessionVersion);

/// <summary>
/// The account as it is in the database now, cached for a minute. A token only knows the plan and the role from
/// the moment of signing in, 7 days ago at worst. <see cref="AccountChanges"/> drops an account from the cache as
/// soon as something in here changes, so the minute only matters for a change made outside this server.
/// </summary>
public sealed class AccountLookup
{
    private static readonly TimeSpan CacheFor = TimeSpan.FromSeconds(60);

    private readonly IMemoryCache _cache;
    private readonly IServiceScopeFactory _scopes;
    private readonly RestoreStore _restores;
    private long _forgotten;

    public AccountLookup(IMemoryCache cache, IServiceScopeFactory scopes, RestoreStore restores)
    {
        _cache = cache;
        _scopes = scopes;
        _restores = restores;
    }

    /// <summary>Null when there is no such account (any more).</summary>
    public async Task<AccountState?> GetAsync(Guid userId)
    {
        var key = CacheKey(userId);
        if (_cache.TryGetValue(key, out AccountState? cached)) return cached;

        var forgotten = Interlocked.Read(ref _forgotten);
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<TurnOneDbContext>();
        var account = await db.Users.AsNoTracking().Where(u => u.Id == userId)
            .Select(u => new AccountState(u.Plan, u.Role, u.SessionVersion)).FirstOrDefaultAsync();

        // Something changed while this was being read: what was read may be the old state, so it isn't kept.
        if (account != null && forgotten == Interlocked.Read(ref _forgotten)) _cache.Set(key, account, CacheFor);
        return account;
    }

    /// <summary>The next request reads the account again.</summary>
    public void Forget(Guid userId)
    {
        Interlocked.Increment(ref _forgotten);
        _cache.Remove(CacheKey(userId));
    }

    // After a restore the same id can be another state of the account.
    private string CacheKey(Guid userId) => $"account:{_restores.TokensValidFrom?.Ticks}:{userId}";
}

/// <summary>
/// Replaces the token's plan and role with <see cref="AccountLookup"/>'s on every authenticated request, so
/// <c>[Authorize(Roles = …)]</c> and every check of the "Plan" claim use the current ones.
/// </summary>
public sealed class AccountClaimsTransformation : IClaimsTransformation
{
    private const string PlanClaim = "Plan";
    private const string MarkerClaim = "AccountFromDatabase";

    private readonly AccountLookup _accounts;

    public AccountClaimsTransformation(AccountLookup accounts)
    {
        _accounts = accounts;
    }

    public async Task<ClaimsPrincipal> TransformAsync(ClaimsPrincipal principal)
    {
        if (principal.HasClaim(c => c.Type == MarkerClaim)) return principal; // already done this request
        if (!Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return principal;

        var account = await _accounts.GetAsync(userId);
        return account == null ? principal : With(principal, account);
    }

    public static ClaimsPrincipal With(ClaimsPrincipal principal, AccountState account)
    {
        var copy = principal.Clone();
        var identity = (ClaimsIdentity)copy.Identity!;
        Replace(identity, PlanClaim, account.Plan.ToString());
        // An overlay's or a Turn One Link's token never has a role, whoever it belongs to.
        if (!TokenScopes.IsScoped(principal)) Replace(identity, identity.RoleClaimType, account.Role.ToString());
        identity.AddClaim(new Claim(MarkerClaim, "1"));
        return copy;
    }

    private static void Replace(ClaimsIdentity identity, string type, string value)
    {
        foreach (var old in identity.FindAll(type).ToList()) identity.RemoveClaim(old);
        identity.AddClaim(new Claim(type, value));
    }
}

/// <summary>Whether a token that is signed and in date still opens the account it was made for.</summary>
public static class Sessions
{
    /// <summary>For <see cref="JwtBearerEvents.OnTokenValidated"/>: on every request that brings a token.</summary>
    public static async Task CheckAsync(TokenValidatedContext context)
    {
        var services = context.HttpContext.RequestServices;

        // After a restore everybody signs in again.
        if (services.GetRequiredService<RestoreStore>().IsTokenTooOld(context.SecurityToken.ValidFrom))
        {
            context.Fail("This token is from before the data was restored.");
            return;
        }
        if (context.Principal == null) return;

        // Scoped tokens (overlay, Turn One Link) are only valid on the paths their scope allows.
        var scope = TokenScopes.GetScope(context.Principal);
        if (scope != null && !TokenScopes.IsAllowedPath(scope, context.HttpContext.Request.Path))
        {
            context.Fail($"Token scope '{scope}' is not valid for this endpoint.");
            return;
        }

        if (!await IsCurrentAsync(context.Principal, services.GetRequiredService<AccountLookup>())) context.Fail("This sign-in is over.");
    }

    public static async Task<bool> IsCurrentAsync(ClaimsPrincipal principal, AccountLookup accounts)
    {
        if (!Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return false;
        if (await accounts.GetAsync(userId) is not { } account) return false;

        // Overlays and Turn One Link are taken back one by one, on their own pages: a new password leaves them.
        return TokenScopes.IsScoped(principal) || VersionOf(principal) == account.SessionVersion;
    }

    /// <summary>Tokens from before the claim existed count as version 0, which every account starts with.</summary>
    private static int VersionOf(ClaimsPrincipal principal) =>
        int.TryParse(principal.FindFirstValue(AuthService.SessionVersionClaim), out var version) ? version : 0;
}
