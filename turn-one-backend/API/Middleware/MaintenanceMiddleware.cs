using System.Text.RegularExpressions;
using Infrastructure.Services.Restore;

namespace API.Middleware;

/// <summary>Turns everything away while a restore replaces the data, except health checks and the restore's own status.</summary>
public class MaintenanceMiddleware
{
    public const string Message = "Turn One is being restored. Try again in a moment.";

    private static readonly Regex RestoreStatus =
        new(@"\A/api/admin/backups/restores/(?!latest/?\z)[^/]+/?\z", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private readonly RequestDelegate _next;
    private readonly MaintenanceGate _gate;

    public MaintenanceMiddleware(RequestDelegate next, MaintenanceGate gate)
    {
        _next = next;
        _gate = gate;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path.Value ?? "";
        if (HttpMethods.IsGet(context.Request.Method) && RestoreStatus.IsMatch(path))
        {
            // A token would make authentication look the user up in the database that is being replaced.
            context.Request.Headers.Remove("Authorization");
            await _next(context);
            return;
        }
        if (IsHealthCheck(path))
        {
            await _next(context);
            return;
        }

        using var request = _gate.TryEnterRequest(context.Abort, IsLongLived(context.Request));
        if (request == null)
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            context.Response.Headers.RetryAfter = "30";
            context.Response.Headers.CacheControl = "no-store";
            await context.Response.WriteAsJsonAsync(new { message = Message, code = "maintenance" });
            return;
        }

        try
        {
            await _next(context);
        }
        catch (Exception) when (request.WasAborted)
        {
            // Cut on purpose.
        }
    }

    private static bool IsHealthCheck(string path) => path.TrimEnd('/').ToLowerInvariant() is "/health" or "/health/live" or "/health/ready";

    private static bool IsLongLived(HttpRequest request) =>
        string.Equals(request.Headers.Upgrade, "websocket", StringComparison.OrdinalIgnoreCase)
        || request.Method == HttpMethods.Connect
        || request.Path.StartsWithSegments("/hubs")
        || request.Path.StartsWithSegments("/api/hubs");
}
