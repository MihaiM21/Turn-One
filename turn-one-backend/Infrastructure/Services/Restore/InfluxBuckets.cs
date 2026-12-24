using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Infrastructure.Services.Backups;

namespace Infrastructure.Services.Restore;

public sealed record InfluxBucket(string Id, string Name);

/// <summary>The buckets of our organisation.</summary>
public interface IInfluxBuckets
{
    Task<IReadOnlyList<InfluxBucket>> ListAsync(CancellationToken ct);
    Task RenameAsync(string id, string name, CancellationToken ct);
    Task DeleteAsync(string id, CancellationToken ct);
}

public sealed class HttpInfluxBuckets : IInfluxBuckets
{
    private const int Page = 100;
    private static readonly HttpClient Client = new(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5) })
    {
        Timeout = TimeSpan.FromSeconds(30),
    };

    private readonly BackupOptions _options;
    private readonly string _org;

    public HttpInfluxBuckets(BackupOptions options, string org)
    {
        _options = options;
        _org = org;
    }

    private sealed record Listing(List<InfluxBucket>? Buckets);

    public async Task<IReadOnlyList<InfluxBucket>> ListAsync(CancellationToken ct)
    {
        var all = new List<InfluxBucket>();
        while (true)
        {
            using var response = await SendAsync(HttpMethod.Get,
                $"/api/v2/buckets?org={Uri.EscapeDataString(_org)}&limit={Page}&offset={all.Count}", null, ct);
            var listing = await response.Content.ReadFromJsonAsync<Listing>(new JsonSerializerOptions(JsonSerializerDefaults.Web), ct);
            all.AddRange(listing?.Buckets ?? new());
            if (listing?.Buckets is not { Count: Page }) return all;
        }
    }

    public async Task RenameAsync(string id, string name, CancellationToken ct)
    {
        using var response = await SendAsync(HttpMethod.Patch, $"/api/v2/buckets/{id}", JsonContent.Create(new { name }), ct);
    }

    public async Task DeleteAsync(string id, CancellationToken ct)
    {
        using var response = await SendAsync(HttpMethod.Delete, $"/api/v2/buckets/{id}", null, ct);
    }

    private async Task<HttpResponseMessage> SendAsync(HttpMethod method, string path, HttpContent? content, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(method, _options.InfluxUrl.TrimEnd('/') + path) { Content = content };
        request.Headers.Authorization = new AuthenticationHeaderValue("Token", _options.InfluxToken);
        var response = await Client.SendAsync(request, ct);
        response.EnsureSuccessStatusCode();
        return response;
    }
}

/// <summary>Restored data goes into buckets of its own, which then take the names of the ones there are.</summary>
public static class InfluxSwap
{
    private static readonly Regex Suffix = new(@"\A(.+)__(new|old)_([0-9a-f]{8})\z", RegexOptions.Compiled);

    public static string New(string bucket, string id) => $"{bucket}__new_{id}";
    public static string Old(string bucket, string id) => $"{bucket}__old_{id}";

    /// <summary>The buckets an <c>influx backup</c> folder holds, with the organisation each was in.</summary>
    public static IReadOnlyList<(string Bucket, string Org)> ReadBackup(string folder, string ourOrg)
    {
        var path = Directory.Exists(folder)
            ? Directory.GetFiles(folder, "*.manifest").OrderBy(p => p, StringComparer.Ordinal).LastOrDefault()
            : null;
        if (path == null) throw new RestoreRefusedException("The InfluxDB part of the backup has no list of buckets.");
        using var manifest = JsonDocument.Parse(File.ReadAllText(path));
        if (!manifest.RootElement.TryGetProperty("buckets", out var buckets) || buckets.ValueKind != JsonValueKind.Array)
            throw new RestoreRefusedException("The InfluxDB part of the backup has no list of buckets.");

        return buckets.EnumerateArray()
            .Select(b => (Bucket: b.GetProperty("bucketName").GetString() ?? "", Org: b.GetProperty("organizationName").GetString() ?? ""))
            .Where(b => b.Bucket.Length > 0 && !b.Bucket.StartsWith('_'))
            // The same name in two organisations: ours wins, there is only room for one.
            .GroupBy(b => b.Bucket, StringComparer.Ordinal)
            .Select(g => g.OrderByDescending(b => b.Org == ourOrg).First())
            .ToList();
    }

    /// <summary>Gives each restored bucket the name of the one there is. The old ones are kept until <see cref="RemoveOldAsync"/>.</summary>
    public static async Task SwitchAsync(IInfluxBuckets buckets, string id, IEnumerable<string> names, CancellationToken ct)
    {
        var all = (await buckets.ListAsync(ct)).ToDictionary(b => b.Name, b => b.Id);
        foreach (var name in names)
        {
            if (all.TryGetValue(name, out var current)) await buckets.RenameAsync(current, Old(name, id), ct);
            await buckets.RenameAsync(all[New(name, id)], name, ct);
        }
    }

    /// <summary>Puts the old names back, wherever the switch got to. Safe to call again.</summary>
    public static async Task UndoAsync(IInfluxBuckets buckets, string id, IReadOnlyCollection<string> added, CancellationToken ct)
    {
        var all = (await buckets.ListAsync(ct)).ToDictionary(b => b.Name, b => b.Id);
        var suffix = $"__old_{id}";
        foreach (var (oldName, oldId) in all.Where(b => b.Key.EndsWith(suffix, StringComparison.Ordinal)).ToList())
        {
            var name = oldName[..^suffix.Length];
            if (all.TryGetValue(name, out var restored)) await buckets.RenameAsync(restored, New(name, id), ct);
            await buckets.RenameAsync(oldId, name, ct);
        }
        foreach (var name in added)
            if (all.TryGetValue(name, out var restored) && !all.ContainsKey(New(name, id)) && !all.ContainsKey(Old(name, id)))
                await buckets.RenameAsync(restored, New(name, id), ct);
    }

    public static async Task RemoveOldAsync(IInfluxBuckets buckets, string id, CancellationToken ct)
    {
        foreach (var bucket in await buckets.ListAsync(ct))
            if (bucket.Name.EndsWith($"__old_{id}", StringComparison.Ordinal))
                await buckets.DeleteAsync(bucket.Id, ct);
    }

    /// <summary>
    /// What a crash can leave behind. Restored copies are removed. An old bucket whose name is free gets it
    /// back; one whose name is taken is kept and returned, since it may be the only copy of something.
    /// </summary>
    public static async Task<IReadOnlyList<string>> CleanUpAsync(IInfluxBuckets buckets, CancellationToken ct)
    {
        var all = await buckets.ListAsync(ct);
        var names = all.Select(b => b.Name).ToHashSet();
        var left = new List<string>();
        foreach (var bucket in all)
        {
            var match = Suffix.Match(bucket.Name);
            if (!match.Success) continue;
            if (match.Groups[2].Value == "new") await buckets.DeleteAsync(bucket.Id, ct);
            else if (names.Add(match.Groups[1].Value)) await buckets.RenameAsync(bucket.Id, match.Groups[1].Value, ct);
            else left.Add(bucket.Name);
        }
        return left;
    }
}
