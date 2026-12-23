using System.Text.RegularExpressions;
using Infrastructure.Services.Backups;
using Npgsql;

namespace Infrastructure.Services.Restore;

/// <summary>Running pg_restore: its arguments, what of the dump may go in, and what its errors mean.</summary>
public static class PgRestore
{
    public const string ApplicationName = "t1-restore";

    // pg_restore 18 sends this to servers older than 17, which don't know the setting.
    private const string HarmlessCommand = "Command was: SET transaction_timeout = 0;";

    private static readonly Regex ErrorStart = new(@"^pg_restore: error:", RegexOptions.Compiled);
    private static readonly Regex Ignored = new(@"errors ignored on restore: (\d+)", RegexOptions.Compiled);
    private static readonly Regex PublicSchema = new(@" (SCHEMA - public|COMMENT - SCHEMA public) ", RegexOptions.Compiled);
    private static readonly Regex OtherSchema = new(@" SCHEMA - (?!public )", RegexOptions.Compiled);
    private static readonly Regex NotOurs = new(@" (EVENT TRIGGER|PUBLICATION|SUBSCRIPTION) ", RegexOptions.Compiled);

    /// <summary>The list for <c>--use-list</c>, from the output of <c>--list</c>. Throws for what a Turn One database doesn't have.</summary>
    public static string UseList(string toc)
    {
        var lines = toc.Split('\n').Select(l => l.TrimEnd('\r')).Where(l => l.Length > 0 && l[0] != ';').ToList();
        if (lines.Count == 0) throw new RestoreRefusedException("The database dump in the backup is empty.");
        if (lines.Any(l => OtherSchema.IsMatch(l) || NotOurs.IsMatch(l)))
            throw new RestoreRefusedException("The database dump holds things a Turn One database doesn't have, so it isn't restored.");
        // The schema is there already.
        return string.Join("\n", lines.Where(l => !PublicSchema.IsMatch(l))) + "\n";
    }

    /// <summary>True when pg_restore did everything that matters.</summary>
    public static bool Succeeded(int exitCode, string error)
    {
        var errors = new List<string>();
        var inError = false;
        foreach (var line in error.Split('\n').Select(l => l.TrimEnd('\r')))
        {
            if (ErrorStart.IsMatch(line))
            {
                errors.Add(line);
                inError = true;
            }
            else if (line.StartsWith("pg_restore:", StringComparison.Ordinal)) inError = false;
            else if (inError) errors[^1] += "\n" + line;
        }

        if (errors.Any(e => !e.Contains(HarmlessCommand, StringComparison.Ordinal))) return false;
        if (exitCode == 0) return true;
        // The count guards against errors cut off the start of a long output.
        var ignored = Ignored.Match(error);
        return errors.Count > 0 && ignored.Success && int.Parse(ignored.Groups[1].Value) == errors.Count;
    }

    /// <summary>What went wrong first, in one line.</summary>
    public static string Reason(string error)
    {
        var lines = error.Split('\n').Select(l => l.Trim()).Where(l => ErrorStart.IsMatch(l)).ToList();
        var first = lines.FirstOrDefault(l => !l.Contains("\"transaction_timeout\"", StringComparison.Ordinal))
            ?? error.Trim().Split('\n').Last().Trim();
        var at = first.IndexOf("ERROR:", StringComparison.Ordinal);
        var reason = at >= 0 ? first[(at + "ERROR:".Length)..].Trim() : first.Replace("pg_restore: error: ", "");
        return reason.Length <= 250 ? reason : reason[..250] + "...";
    }

    /// <summary>The output without the lines that quote rows, which can hold what an account holds.</summary>
    public static string WithoutRows(string error) =>
        string.Join("\n", error.Split('\n').Where(l => !l.TrimStart().StartsWith("DETAIL:") && !l.TrimStart().StartsWith("CONTEXT:")));

    public static ToolCall ListCall(string pgRestore, string dump) =>
        new(pgRestore, new[] { "--list", dump }, new Dictionary<string, string>());

    public static ToolCall RestoreCall(string pgRestore, string connectionString, string useList, string dump)
    {
        var connection = new NpgsqlConnectionStringBuilder(connectionString);
        var arguments = new List<string>
        {
            "--no-owner", "--no-privileges", "--no-password",
            $"--use-list={useList}",
            $"--host={connection.Host}",
            $"--port={connection.Port}",
            $"--dbname={connection.Database}",
        };
        if (!string.IsNullOrEmpty(connection.Username)) arguments.Add($"--username={connection.Username}");
        arguments.Add(dump);

        var environment = new Dictionary<string, string>
        {
            ["PGSSLMODE"] = connection.SslMode switch
            {
                SslMode.Disable => "disable",
                SslMode.Allow => "allow",
                SslMode.Require => "require",
                SslMode.VerifyCA => "verify-ca",
                SslMode.VerifyFull => "verify-full",
                _ => "prefer",
            },
            ["PGCONNECT_TIMEOUT"] = "15",
            ["PGAPPNAME"] = ApplicationName,
            // The errors are read, so they have to be in one language.
            ["LC_MESSAGES"] = "C",
            ["LANG"] = "C",
        };
        if (!string.IsNullOrEmpty(connection.Password)) environment["PGPASSWORD"] = connection.Password;
        if (!string.IsNullOrEmpty(connection.RootCertificate)) environment["PGSSLROOTCERT"] = connection.RootCertificate;
        return new ToolCall(pgRestore, arguments, environment);
    }
}
