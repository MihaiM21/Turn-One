using System.Text.RegularExpressions;
using Npgsql;

namespace Infrastructure.Services.Backups;

/// <summary>Keeps passwords and tokens out of anything that is shown or logged.</summary>
public static class BackupText
{
    private const int ShownChars = 300;
    private static readonly Regex Assignments = new(@"(?i)\b(password|pwd|token)\s*[=:]\s*[^\s;,]+", RegexOptions.Compiled);
    private static readonly Regex UrlCredentials = new(@"(?<=://)[^/\s:@]+:[^/\s@]+@", RegexOptions.Compiled);

    public static string Redact(string text, BackupOptions options) => Redact(text, Secrets(options));

    public static string Redact(string text, IEnumerable<string> secrets)
    {
        foreach (var secret in secrets.Where(s => s.Length >= 3).OrderByDescending(s => s.Length))
            text = text.Replace(secret, "***", StringComparison.Ordinal);
        text = Assignments.Replace(text, "$1=***");
        return UrlCredentials.Replace(text, "***@");
    }

    /// <summary>The last lines of a tool's error output, where the reason usually is.</summary>
    public static string Short(string error, BackupOptions options) => Short(error, Secrets(options));

    public static string Short(string error, IEnumerable<string> secrets)
    {
        var lines = Redact(error, secrets).Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var text = string.Join(" ", lines.TakeLast(3));
        return text.Length <= ShownChars ? text : "..." + text[^ShownChars..];
    }

    public static IEnumerable<string> Secrets(BackupOptions options)
    {
        if (options.InfluxToken.Length >= 3) yield return options.InfluxToken;
        string? password = null;
        try { password = new NpgsqlConnectionStringBuilder(options.ConnectionString).Password; }
        catch (ArgumentException) { }
        if (password is { Length: >= 3 }) yield return password;
    }
}
