using System.Data;
using Npgsql;

namespace Infrastructure.Services.Backups;

public sealed record PostgresFacts(string ServerVersion, int ServerMajor, long SizeBytes, int Tables);

/// <summary>A frozen view of the database, so the row counts and the dump describe the same moment.</summary>
public interface IPostgresSnapshot : IAsyncDisposable
{
    string SnapshotId { get; }
    IReadOnlyDictionary<string, long> Rows { get; }
}

public interface IPostgresSource
{
    Task<PostgresFacts> GetFactsAsync(CancellationToken ct);
    Task<IPostgresSnapshot> OpenSnapshotAsync(CancellationToken ct);
}

public sealed class NpgsqlPostgresSource : IPostgresSource
{
    private const string UserTables =
        "FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace " +
        "WHERE c.relkind = 'r' AND n.nspname <> 'information_schema' AND n.nspname NOT LIKE 'pg\\_%' " +
        // What a restore moved aside isn't dumped either.
        "AND n.nspname NOT LIKE 't1\\_before\\_%' AND n.nspname NOT LIKE 't1\\_old\\_%'";

    private readonly BackupOptions _options;

    public NpgsqlPostgresSource(BackupOptions options) => _options = options;

    public async Task<PostgresFacts> GetFactsAsync(CancellationToken ct)
    {
        await using var connection = await OpenAsync(ct);
        await using var command = new NpgsqlCommand(
            "SELECT current_setting('server_version'), current_setting('server_version_num')::int, " +
            $"pg_database_size(current_database()), (SELECT count(*) {UserTables})", connection);
        await using var reader = await command.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return new PostgresFacts(
            reader.GetString(0).Split(' ')[0],
            reader.GetInt32(1) / 10000,
            reader.GetInt64(2),
            (int)reader.GetInt64(3));
    }

    public async Task<IPostgresSnapshot> OpenSnapshotAsync(CancellationToken ct)
    {
        var connection = await OpenAsync(ct);
        try
        {
            var transaction = await connection.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
            await using var export = new NpgsqlCommand("SELECT pg_export_snapshot()", connection, transaction);
            var id = (string)(await export.ExecuteScalarAsync(ct))!;

            var tables = new List<(string Schema, string Name)>();
            await using (var list = new NpgsqlCommand($"SELECT n.nspname, c.relname {UserTables} ORDER BY 1, 2", connection, transaction))
            await using (var reader = await list.ExecuteReaderAsync(ct))
                while (await reader.ReadAsync(ct))
                    tables.Add((reader.GetString(0), reader.GetString(1)));

            var rows = new Dictionary<string, long>();
            foreach (var (schema, name) in tables)
            {
                await using var count = new NpgsqlCommand($"SELECT count(*) FROM ONLY {Quote(schema)}.{Quote(name)}", connection, transaction)
                {
                    CommandTimeout = 600,
                };
                rows[$"{schema}.{name}"] = (long)(await count.ExecuteScalarAsync(ct))!;
            }
            return new Snapshot(connection, id, rows);
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }

    private async Task<NpgsqlConnection> OpenAsync(CancellationToken ct)
    {
        var builder = new NpgsqlConnectionStringBuilder(_options.ConnectionString) { Pooling = false };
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

    private static string Quote(string identifier) => "\"" + identifier.Replace("\"", "\"\"") + "\"";

    private sealed class Snapshot : IPostgresSnapshot
    {
        private readonly NpgsqlConnection _connection;

        public Snapshot(NpgsqlConnection connection, string id, IReadOnlyDictionary<string, long> rows)
        {
            _connection = connection;
            SnapshotId = id;
            Rows = rows;
        }

        public string SnapshotId { get; }
        public IReadOnlyDictionary<string, long> Rows { get; }

        // Closing the connection ends the transaction.
        public ValueTask DisposeAsync() => _connection.DisposeAsync();
    }
}
