using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.DependencyInjection;

namespace API.Security;

/// <summary>
/// Per-client-IP rate limits for the endpoints that are worth brute-forcing or spamming
/// (login, registration, password reset, contact forms, device pairing) and for telemetry WebSocket connects.
/// </summary>
public static class RateLimits
{
    public const string Auth = "auth";
    public const string PasswordReset = "password-reset";
    public const string Forms = "forms";
    public const string PairingStart = "pairing-start";
    public const string DeviceTokens = "device-tokens";
    public const string Uploads = "uploads";
    public const string Beta = "beta";
    public const string Profile = "profile";

    private const string TelemetrySocketPath = "/api/ws/telemetry";

    /// <summary>
    /// The API sits behind Cloudflare, so the TCP peer is a Cloudflare edge. Use the client IP
    /// Cloudflare reports, then X-Forwarded-For, then the peer address.
    /// </summary>
    public static string ClientIp(HttpContext context)
    {
        var cf = context.Request.Headers["CF-Connecting-IP"].ToString();
        if (!string.IsNullOrWhiteSpace(cf)) return cf.Trim();

        var forwarded = context.Request.Headers["X-Forwarded-For"].ToString();
        if (!string.IsNullOrWhiteSpace(forwarded)) return forwarded.Split(',')[0].Trim();

        return context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }

    public static IServiceCollection AddTurnOneRateLimits(this IServiceCollection services)
    {
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (ctx, token) =>
            {
                if (ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                    ctx.HttpContext.Response.Headers.RetryAfter = ((int)retryAfter.TotalSeconds).ToString();
                await ctx.HttpContext.Response.WriteAsJsonAsync(new { message = "Too many requests — try again later." }, token);
            };

            options.AddPolicy(Auth, ctx => Window(ClientIp(ctx), permits: 10, TimeSpan.FromMinutes(1)));
            options.AddPolicy(PasswordReset, ctx => Window(ClientIp(ctx), permits: 5, TimeSpan.FromMinutes(15)));
            options.AddPolicy(Forms, ctx => Window(ClientIp(ctx), permits: 5, TimeSpan.FromHours(1)));
            options.AddPolicy(PairingStart, ctx => Window(ClientIp(ctx), permits: 10, TimeSpan.FromHours(1)));
            // Link polls every 5 s while a code is shown and refreshes every ~15 min.
            options.AddPolicy(DeviceTokens, ctx => Window(ClientIp(ctx), permits: 30, TimeSpan.FromMinutes(1)));
            // HCR-007: per account (not IP), generous enough for a stint plus a backlog after being offline.
            options.AddPolicy(Uploads, ctx => Window(
                "upload:" + (ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? ClientIp(ctx)),
                permits: 240, TimeSpan.FromHours(1)));
            // Closed-beta application edits: per account, a handful of saves is plenty.
            options.AddPolicy(Beta, ctx => Window(
                "beta:" + (ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? ClientIp(ctx)),
                permits: 10, TimeSpan.FromHours(1)));

            // Changing the email address asks for the password: per account, so a token alone can't guess it.
            options.AddPolicy(Profile, ctx => Window(
                "profile:" + (ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? ClientIp(ctx)),
                permits: 10, TimeSpan.FromMinutes(10)));

            // The telemetry socket is plain middleware (no endpoint), so it is limited globally by path.
            // Downloading, copying and restoring ask for the password again. Those endpoints are limited per IP (Auth);
            // this also limits them together per account, so changing address doesn't give more guesses.
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
                ctx.Request.Path.StartsWithSegments(TelemetrySocketPath)
                    ? Window("ws:" + ClientIp(ctx), permits: 30, TimeSpan.FromMinutes(1))
                    : IsBackupPasswordCheck(ctx.Request)
                        ? Window("backup-password:" + (ctx.User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? ClientIp(ctx)),
                            permits: 10, TimeSpan.FromMinutes(10))
                        : RateLimitPartition.GetNoLimiter("none"));
        });
        return services;
    }

    private static bool IsBackupPasswordCheck(HttpRequest request) =>
        HttpMethods.IsPost(request.Method)
        && request.Path.StartsWithSegments("/api/admin/backups")
        && new[] { "/download", "/copy", "/restore" }.Any(end =>
            request.Path.Value!.TrimEnd('/').EndsWith(end, StringComparison.OrdinalIgnoreCase));

    private static RateLimitPartition<string> Window(string key, int permits, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = permits,
            Window = window,
            QueueLimit = 0,
        });
}
