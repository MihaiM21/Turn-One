using System.Reflection;
using System.Text;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Infrastructure.Services.Backups;

/// <summary><see cref="Problem"/> is set when it can't be restored; <see cref="IsNewer"/>: only because this build is older.</summary>
public sealed record DumpVerdict(bool IsNewer, string? Problem)
{
    public bool IsUsable => Problem == null || IsNewer;
}

/// <summary>Reads a dump without running anything in it.</summary>
public sealed class DumpCheck
{
    private const int LargestAnswer = 8 * 1024 * 1024;

    private static readonly Lazy<HashSet<string>> Known = new(() => typeof(TurnOneDbContext).Assembly.GetTypes()
        .Select(t => t.GetCustomAttribute<MigrationAttribute>()?.Id)
        .OfType<string>()
        .ToHashSet(StringComparer.Ordinal));

    private readonly IPostgresTools _tools;
    private readonly IToolRunner _runner;

    public DumpCheck(IPostgresTools tools, IToolRunner runner)
    {
        _tools = tools;
        _runner = runner;
    }

    public static IReadOnlySet<string> KnownMigrations => Known.Value;

    /// <param name="open">A fresh stream over the dump each time it is called.</param>
    public async Task<DumpVerdict> CheckAsync(Func<Stream> open, CancellationToken ct)
    {
        const string unreadable = "The database dump in it can't be read.";
        if (await _tools.NewestRestoreAsync(ct) is not { } restore)
            return new DumpVerdict(false, "pg_restore isn't installed on the server, so the dump can't be checked.");

        if (await ReadAsync(restore, open, new[] { "--list" }, ct) is not { } list) return new DumpVerdict(false, unreadable);
        var lines = list.Split('\n');
        bool Has(string table) => lines.Any(l => l.Contains($" TABLE public {table} ", StringComparison.Ordinal));
        if (!Has("Users") || !Has("__EFMigrationsHistory"))
            return new DumpVerdict(false, "The database in it isn't a Turn One database.");

        var script = await ReadAsync(restore, open, new[] { "--data-only", "--table=__EFMigrationsHistory", "--file=-" }, ct);
        var migrations = script == null ? new List<string>() : CopiedKeys(script);
        if (migrations.Count == 0) return new DumpVerdict(false, unreadable);

        return migrations.All(KnownMigrations.Contains)
            ? new DumpVerdict(false, null)
            : new DumpVerdict(true, "It comes from a newer Turn One than this one.");
    }

    /// <summary>The first column of every row of the COPY blocks in a script.</summary>
    private static List<string> CopiedKeys(string script)
    {
        var keys = new List<string>();
        var inside = false;
        foreach (var line in script.Split('\n').Select(l => l.TrimEnd('\r')))
        {
            if (line == "\\.") inside = false;
            else if (inside) keys.Add(line.Split('\t')[0]);
            else if (line.StartsWith("COPY ", StringComparison.Ordinal)) inside = true;
        }
        return keys;
    }

    private async Task<string?> ReadAsync(PostgresTool restore, Func<Stream> open, string[] arguments, CancellationToken ct)
    {
        var call = new ToolCall(restore.Path, arguments, new Dictionary<string, string>())
        {
            Input = async (input, token) =>
            {
                await using var dump = open();
                await dump.CopyToAsync(input, token);
            },
        };
        using var answer = new BoundedStream(LargestAnswer);
        try
        {
            var result = await _runner.RunAsync(call, answer, ct);
            return result.ExitCode == 0 ? Encoding.UTF8.GetString(answer.ToArray()) : null;
        }
        catch (InvalidDataException)
        {
            return null;
        }
    }

    private sealed class BoundedStream : MemoryStream
    {
        private readonly int _limit;

        public BoundedStream(int limit) => _limit = limit;

        public override void Write(byte[] buffer, int offset, int count)
        {
            Grow(count);
            base.Write(buffer, offset, count);
        }

        public override ValueTask WriteAsync(ReadOnlyMemory<byte> buffer, CancellationToken ct = default)
        {
            Grow(buffer.Length);
            return base.WriteAsync(buffer, ct);
        }

        public override Task WriteAsync(byte[] buffer, int offset, int count, CancellationToken ct)
        {
            Grow(count);
            return base.WriteAsync(buffer, offset, count, ct);
        }

        private void Grow(int count)
        {
            if (Length + count > _limit) throw new InvalidDataException("The answer is too long.");
        }
    }
}
