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

    Task DropAsideAsync(string id, CancellationToken ct);

    /// <summary>Ids of restores whose old data is still aside.</summary>
    Task<IReadOnlyList<string>> FindAsideAsync(CancellationToken ct);
}

public sealed class NpgsqlRestoreDatabase : IRestoreDatabase
{
    public const string SchemaPrefix = "t1_before_";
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

    public async Task DropAsideAsync(string id, CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await ExecuteAsync(connection, null, $"DROP SCHEMA IF EXISTS {Quote(Schema(id))} CASCADE", ct);
    }

    public async Task<IReadOnlyList<string>> FindAsideAsync(CancellationToken ct)
    {
        try
        {
            await using var connection = await OpenAsync(ct);
            var schemas = await ReadAsync(connection, null,
                @"SELECT nspname FROM pg_catalog.pg_namespace WHERE nspname LIKE 't1\_before\_%' ORDER BY 1", r => r.GetString(0), ct);
            return schemas.Select(s => s[SchemaPrefix.Length..]).ToList();
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.InvalidCatalogName)
        {
            return Array.Empty<string>(); // a first start: Migrate creates the database
        }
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

    private static string Schema(string id) =>
        id.Length is > 0 and <= 32 && id.All(char.IsAsciiHexDigitLower)
            ? SchemaPrefix + id
            : throw new ArgumentException("Not a restore id.", nameof(id));

    private static string Quote(string identifier) => "\"" + identifier.Replace("\"", "\"\"") + "\"";
}
