using System.Text.Json;

namespace Infrastructure.Services.Backups;

public interface IInfluxHealth
{
    /// <summary>The server's version. Throws when InfluxDB can't be reached or isn't healthy.</summary>
    Task<string> GetVersionAsync(CancellationToken ct);
}

public sealed class HttpInfluxHealth : IInfluxHealth
{
    private static readonly HttpClient Client = new(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5) });

    private readonly BackupOptions _options;

    public HttpInfluxHealth(BackupOptions options) => _options = options;

    public async Task<string> GetVersionAsync(CancellationToken ct)
    {
        using var response = await Client.GetAsync(_options.InfluxUrl.TrimEnd('/') + "/health", ct);
        response.EnsureSuccessStatusCode();
        using var health = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
        return health.RootElement.TryGetProperty("version", out var version)
            ? (version.GetString() ?? "").TrimStart('v')
            : "";
    }
}
