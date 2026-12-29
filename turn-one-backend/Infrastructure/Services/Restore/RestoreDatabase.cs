using Npgsql;

namespace Infrastructure.Services.Restore;

/// <summary>What a restore does to PostgreSQL besides pg_restore.</summary>
public interface IRestoreDatabase
{
    /// <summary>Rows per table of <c>public</c>, keyed "public.name" like the manifest.</summary>
    Task<IReadOnlyDictionary<string, long>> CountRowsAsync(CancellationToken ct);

    /// <summary>Moves what is in <c>public</c> into a schema of its own, all or nothing.</summary>
    Task MoveAsideAsync(string id, CancellationToken ct);

    /// <summary>Drops what is in <c>public</c> now and moves the old things back, all or nothing.</summary>
    Task MoveBackAsync(string id, CancellationToken ct);

    /// <summary>
    /// Makes the new data the data, in one statement: from then on what was moved aside is only waiting to be
    /// removed. The database itself remembers it, so it doesn't depend on a file that can be lost.
    /// </summary>
    Task CommitAsync(string id, CancellationToken ct);

    /// <summary>Removes the old data of a restore that was committed.</summary>
    Task DropOldAsync(string id, CancellationToken ct);

    Task<LeftBehind> FindAsideAsync(CancellationToken ct);

    /// <summary>
    /// Holds restoring for this server until it is disposed or the connection ends. Null while another
    /// server on the same database holds it.
    /// </summary>
    Task<IAsyncDisposable?> TryHoldAsync(CancellationToken ct);
}

/// <summary>Ids of restores whose old data is still there: to be put back, or to be removed.</summary>
public sealed record LeftBehind(IReadOnlyList<string> Unfinished, IReadOnlyList<string> Finished)
{
    public bool IsNothing => Unfinished.Count == 0 && Finished.Count == 0;
}

public sealed class NpgsqlRestoreDatabase : IRestoreDatabase
{
    public const string SchemaPrefix = "t1_before_";
    public const string FinishedPrefix = "t1_old_";
    /// <summary>Any number does, as long as every version of Turn One uses the same.</summary>
    private const long HoldKey = 0x7431_7265_7374_6F72;
    private const string NotOfAnExtension =
        "NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend e WHERE e.classid = '{0}'::regclass AND e.objid = {1} AND e.deptype = 'e')";

    private readonly string _connectionString;

    public NpgsqlRestoreDatabase(string connectionString) => _connectionString = connectionString;

    public async Task<IReadOnlyDictionary<string, long>> CountRowsAsync(CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        var names = await ReadAsync(connection, null,
            "SELECT c.relname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace " +
            "WHERE n.nspname = 'public' AND c.relkind = 'r' AND " + string.Format(NotOfAnExtension, "pg_class", "c.oid"),
            r => r.GetString(0), ct);

        var rows = new Dictionary<string, long>();
        foreach (var name in names)
        {
            await using var count = new NpgsqlCommand($"SELECT count(*) FROM ONLY public.{Quote(name)}", connection) { CommandTimeout = 600 };
            rows[$"public.{name}"] = (long)(await count.ExecuteScalarAsync(ct))!;
        }
        return rows;
    }

    public async Task MoveAsideAsync(string id, CancellationToken ct)
    {
        var aside = Schema(id);
        await using var connection = await OpenAsync(ct);
        await using var transaction = await BeginAsync(connection, ct);
        await ExecuteAsync(connection, transaction, $"CREATE SCHEMA {Quote(aside)}", ct);
        foreach (var (kind, name) in await ObjectsAsync(connection, transaction, "public", ct))
            await ExecuteAsync(connection, transaction, $"ALTER {kind} {name} SET SCHEMA {Quote(aside)}", ct);
        await transaction.CommitAsync(ct);
    }

    public async Task MoveBackAsync(string id, CancellationToken ct)
    {
        var aside = Schema(id);
        await using var connection = await OpenAsync(ct);
        await StopOthersAsync(connection, ct);
        await using var transaction = await BeginAsync(connection, ct);
        foreach (var (kind, name) in await ObjectsAsync(connection, transaction, "public", ct))
            await ExecuteAsync(connection, transaction, $"DROP {kind} IF EXISTS {name} CASCADE", ct);
        foreach (var (kind, name) in await ObjectsAsync(connection, transaction, aside, ct))
            await ExecuteAsync(connection, transaction, $"ALTER {kind} {name} SET SCHEMA public", ct);
        await ExecuteAsync(connection, transaction, $"DROP SCHEMA {Quote(aside)}", ct);
        await transaction.CommitAsync(ct);
    }

    public async Task CommitAsync(string id, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await ExecuteAsync(connection, null, $"ALTER SCHEMA {Quote(Schema(id))} RENAME TO {Quote(Schema(id, FinishedPrefix))}", ct);
    }

    public async Task DropOldAsync(string id, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        // It can be done later: a start doesn't wait for somebody who is still reading it.
        await ExecuteAsync(connection, null, $"SET lock_timeout = '30s'; DROP SCHEMA IF EXISTS {Quote(Schema(id, FinishedPrefix))} CASCADE", ct);
    }

    public async Task<LeftBehind> FindAsideAsync(CancellationToken ct)
    {
        try
        {
            await using var connection = await OpenAsync(ct);
            var schemas = await ReadAsync(connection, null,
                @"SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname LIKE 't1\_before\_%' OR nspname LIKE 't1\_old\_%' ORDER BY 1",
                r => r.GetString(0), ct);
            List<string> Of(string prefix) => schemas.Where(s => s.StartsWith(prefix, StringComparison.Ordinal)).Select(s => s[prefix.Length..]).ToList();
            return new LeftBehind(Of(SchemaPrefix), Of(FinishedPrefix));
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.InvalidCatalogName)
        {
            return new LeftBehind(Array.Empty<string>(), Array.Empty<string>()); // a first start: Migrate creates the database
        }
    }

    public async Task<IAsyncDisposable?> TryHoldAsync(CancellationToken ct)
    {
        NpgsqlConnection connection;
        try
        {
            connection = await OpenAsync(ct);
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.InvalidCatalogName)
        {
            return new NothingToHold();
        }

        try
        {
            // The lock ends with its connection, so a server that is gone has to be noticed within a minute.
            await ExecuteAsync(connection, null, "SET tcp_keepalives_idle = 30; SET tcp_keepalives_interval = 10; SET tcp_keepalives_count = 3", ct);
            await using var take = new NpgsqlCommand("SELECT pg_try_advisory_lock($1)", connection) { Parameters = { new() { Value = HoldKey } } };
            if ((bool)(await take.ExecuteScalarAsync(ct))!) return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
        await connection.DisposeAsync();
        return null;
    }

    private sealed class NothingToHold : IAsyncDisposable
    {
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }

    // A pg_restore whose server process outlived it still holds locks.
    private static Task StopOthersAsync(NpgsqlConnection connection, CancellationToken ct) => ExecuteAsync(connection, null,
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() " +
        $"AND application_name = '{PgRestore.ApplicationName}' AND pid <> pg_backend_pid()", ct);

    /// <summary>Everything in a schema that belongs to no extension, as SQL names, in an order that can be moved or dropped.</summary>
    private static async Task<List<(string Kind, string Name)>> ObjectsAsync(
        NpgsqlConnection connection, NpgsqlTransaction transaction, string schema, CancellationToken ct)
    {
        var inSchema = $"n.nspname = '{schema}'";
        var found = new List<(string, string)>();

        // A sequence that belongs to a column goes wherever its table goes.
        found.AddRange(await ReadAsync(connection, transaction,
            "SELECT CASE c.relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW' WHEN 'S' THEN 'SEQUENCE' " +
            "WHEN 'f' THEN 'FOREIGN TABLE' ELSE 'TABLE' END, format('%I.%I', n.nspname, c.relname) " +
            "FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace " +
            $"WHERE {inSchema} AND c.relkind IN ('r','p','v','m','f','S') AND {string.Format(NotOfAnExtension, "pg_class", "c.oid")} " +
            "AND NOT (c.relkind = 'S' AND EXISTS (SELECT 1 FROM pg_catalog.pg_depend o WHERE o.classid = 'pg_class'::regclass " +
            "AND o.objid = c.oid AND o.refclassid = 'pg_class'::regclass AND o.deptype IN ('a','i'))) " +
            "ORDER BY c.relkind NOT IN ('v','m'), c.oid DESC",
            r => (r.GetString(0), r.GetString(1)), ct));

        found.AddRange(await ReadAsync(connection, transaction,
            "SELECT 'ROUTINE', format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) " +
            "FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace " +
            $"WHERE {inSchema} AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_depend o WHERE o.classid = 'pg_proc'::regclass " +
            "AND o.objid = p.oid AND o.deptype IN ('e','i'))",
            r => (r.GetString(0), r.GetString(1)), ct));

        found.AddRange(await ReadAsync(connection, transaction,
            "SELECT CASE t.typtype WHEN 'd' THEN 'DOMAIN' ELSE 'TYPE' END, format('%I.%I', n.nspname, t.typname) " +
            "FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace " +
            $"WHERE {inSchema} AND (t.typtype IN ('e','d','r') OR (t.typtype = 'c' AND EXISTS " +
            "(SELECT 1 FROM pg_catalog.pg_class c WHERE c.oid = t.typrelid AND c.relkind = 'c'))) " +
            $"AND {string.Format(NotOfAnExtension, "pg_type", "t.oid")}",
            r => (r.GetString(0), r.GetString(1)), ct));

        return found;
    }

    private async Task<NpgsqlConnection> OpenAsync(CancellationToken ct)
    {
        var builder = new NpgsqlConnectionStringBuilder(_connectionString) { Pooling = false, ApplicationName = "t1-restore-server" };
        var connection = new NpgsqlConnection(builder.ConnectionString);
        try
        {
            await connection.OpenAsync(ct);
            return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }

    private static async Task<NpgsqlTransaction> BeginAsync(NpgsqlConnection connection, CancellationToken ct)
    {
        var transaction = await connection.BeginTransactionAsync(ct);
        await ExecuteAsync(connection, transaction, "SET LOCAL lock_timeout = '30s'", ct);
        return transaction;
    }

    private static async Task ExecuteAsync(NpgsqlConnection connection, NpgsqlTransaction? transaction, string sql, CancellationToken ct)
    {
        await using var command = new NpgsqlCommand(sql, connection, transaction) { CommandTimeout = 600 };
        await command.ExecuteNonQueryAsync(ct);
    }

    private static async Task<List<T>> ReadAsync<T>(
        NpgsqlConnection connection, NpgsqlTransaction? transaction, string sql, Func<NpgsqlDataReader, T> read, CancellationToken ct)
    {
        await using var command = new NpgsqlCommand(sql, connection, transaction);
        await using var reader = await command.ExecuteReaderAsync(ct);
        var rows = new List<T>();
        while (await reader.ReadAsync(ct)) rows.Add(read(reader));
        return rows;
    }

    private static string Schema(string id, string prefix = SchemaPrefix) =>
        id.Length is > 0 and <= 32 && id.All(char.IsAsciiHexDigitLower)
            ? prefix + id
            : throw new ArgumentException("Not a restore id.", nameof(id));

    private static string Quote(string identifier) => "\"" + identifier.Replace("\"", "\"\"") + "\"";
}
