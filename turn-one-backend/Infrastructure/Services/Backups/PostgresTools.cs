using System.Text.RegularExpressions;

namespace Infrastructure.Services.Backups;

public sealed record PostgresTool(string Path, int Major, string Version);

/// <summary>
/// Picks the client tool to use when several major versions are installed: the wanted one when it is there,
/// else the oldest that is newer.
/// </summary>
public interface IPostgresTools
{
    /// <summary>A pg_dump that can dump a server of this major version, or null.</summary>
    Task<PostgresTool?> DumpForAsync(int serverMajor, CancellationToken ct);

    /// <summary>A pg_restore that can read a dump made by pg_dump of this major version, or null.</summary>
    Task<PostgresTool?> RestoreForAsync(int dumpMajor, CancellationToken ct);

    /// <summary>The newest pg_restore there is, which reads every older dump, or null.</summary>
    Task<PostgresTool?> NewestRestoreAsync(CancellationToken ct);
}

/// <summary>Every pg_dump found. <see cref="Unreadable"/>: one ran but didn't say its version.</summary>
public sealed record DumpTools(IReadOnlyList<PostgresTool> Found, bool Unreadable)
{
    public PostgresTool? For(int major) => Pick(Found, major);

    internal static PostgresTool? Pick(IEnumerable<PostgresTool> tools, int major) =>
        tools.Where(t => t.Major >= major).OrderBy(t => t.Major).FirstOrDefault();
}

public sealed class PostgresTools : IPostgresTools
{
    private static readonly TimeSpan CacheTime = TimeSpan.FromMinutes(1);
    private static readonly TimeSpan StartTimeout = TimeSpan.FromSeconds(15);

    private readonly BackupOptions _options;
    private readonly IToolRunner _runner;
    private readonly TimeProvider _time;
    private readonly Dictionary<string, (DateTimeOffset At, string? Output)> _answers = new();

    public PostgresTools(BackupOptions options, IToolRunner runner, TimeProvider time)
    {
        _options = options;
        _runner = runner;
        _time = time;
    }

    public async Task<DumpTools> DumpsAsync(bool useCache, CancellationToken ct)
    {
        var (found, unreadable) = await FindAsync("pg_dump", _options.PgDumpPath, useCache, ct);
        return new DumpTools(found, unreadable);
    }

    public async Task<PostgresTool?> DumpForAsync(int serverMajor, CancellationToken ct) =>
        (await DumpsAsync(useCache: true, ct)).For(serverMajor);

    public async Task<PostgresTool?> RestoreForAsync(int dumpMajor, CancellationToken ct) =>
        DumpTools.Pick((await FindAsync("pg_restore", RestorePath(), useCache: true, ct)).Found, dumpMajor);

    public async Task<PostgresTool?> NewestRestoreAsync(CancellationToken ct) =>
        (await FindAsync("pg_restore", RestorePath(), useCache: true, ct)).Found.OrderByDescending(t => t.Major).FirstOrDefault();

    // pg_restore lives beside the configured pg_dump.
    private string RestorePath() =>
        Path.GetDirectoryName(_options.PgDumpPath) is { Length: > 0 } folder
            ? Path.Combine(folder, "pg_restore" + Path.GetExtension(_options.PgDumpPath))
            : "pg_restore";

    private async Task<(List<PostgresTool> Found, bool Unreadable)> FindAsync(
        string name, string single, bool useCache, CancellationToken ct)
    {
        var suffix = OperatingSystem.IsWindows() ? ".exe" : "";
        var paths = _options.PgToolsDirectories.Select(d => Path.Combine(d, name + suffix)).Append(single).Distinct();

        var found = new List<PostgresTool>();
        var unreadable = false;
        foreach (var path in paths)
        {
            if (await AskAsync(path, useCache, ct) is not { } answer) continue;
            var version = Regex.Match(answer, @"[0-9]+\.[0-9]+(\.[0-9]+)?").Value;
            if (version.Length == 0) unreadable = true;
            else found.Add(new PostgresTool(path, int.Parse(version.Split('.')[0]), version));
        }
        return (found, unreadable);
    }

    /// <summary>What the tool says about itself, or null when it can't be started or fails.</summary>
    private async Task<string?> AskAsync(string path, bool useCache, CancellationToken ct)
    {
        lock (_answers)
            if (useCache && _answers.TryGetValue(path, out var cached) && _time.GetUtcNow() - cached.At < CacheTime)
                return cached.Output;

        string? output = null;
        try
        {
            // Not the caller's short limit: a slow first start would be cached as "not installed".
            using var limit = new CancellationTokenSource(StartTimeout);
            var result = await _runner.RunAsync(new ToolCall(path, new[] { "--version" }, new Dictionary<string, string>()), null, limit.Token);
            if (result.ExitCode == 0) output = result.Output;
        }
        catch (Exception ex) when (ex is ToolMissingException or OperationCanceledException) { }

        ct.ThrowIfCancellationRequested();
        lock (_answers) _answers[path] = (_time.GetUtcNow(), output);
        return output;
    }
}
