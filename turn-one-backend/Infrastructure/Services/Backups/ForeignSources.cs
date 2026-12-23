using System.Security.Cryptography;
using Npgsql;

namespace Infrastructure.Services.Backups;

public sealed record ForeignDatabase(bool IsTurnOne, bool IsOwn, PostgresFacts Facts);

/// <summary>Databases other than the one this server uses, for copying.</summary>
public interface IPostgresSources
{
    Task<ForeignDatabase> InspectAsync(string connectionString, string ownConnectionString, CancellationToken ct);
    IPostgresSource For(string connectionString);
}

public interface IInfluxSources
{
    IInfluxHealth For(string url);
}

public sealed class NpgsqlPostgresSources : IPostgresSources
{
    public IPostgresSource For(string connectionString) => new NpgsqlPostgresSource(new BackupOptions
    {
        Directory = "",
        UploadsDirectory = "",
        ConnectionString = connectionString,
    });

    public async Task<ForeignDatabase> InspectAsync(string connectionString, string ownConnectionString, CancellationToken ct)
    {
        await using var other = new NpgsqlConnection(connectionString);
        await other.OpenAsync(ct);
        await using var tables = new NpgsqlCommand(
            """SELECT to_regclass('public."Users"') IS NOT NULL AND to_regclass('public."__EFMigrationsHistory"') IS NOT NULL""", other);
        var isTurnOne = (bool)(await tables.ExecuteScalarAsync(ct))!;
        var facts = await For(connectionString).GetFactsAsync(ct);
        return new ForeignDatabase(isTurnOne, await IsSameDatabaseAsync(other, ownConnectionString, ct), facts);
    }

    /// <summary>
    /// Advisory locks belong to one database of one running server, so a lock taken here that the other
    /// connection can't get means both are the same, whatever the host names say.
    /// </summary>
    private static async Task<bool> IsSameDatabaseAsync(NpgsqlConnection other, string ownConnectionString, CancellationToken ct)
    {
        var key = BitConverter.ToInt64(RandomNumberGenerator.GetBytes(8));
        await using var own = new NpgsqlConnection(new NpgsqlConnectionStringBuilder(ownConnectionString) { Pooling = false }.ConnectionString);
        await own.OpenAsync(ct);
        await using var holding = await own.BeginTransactionAsync(ct);
        await using var take = new NpgsqlCommand("SELECT pg_advisory_xact_lock($1)", own, holding) { Parameters = { new() { Value = key } } };
        await take.ExecuteNonQueryAsync(ct);

        await using var trying = await other.BeginTransactionAsync(ct);
        await using var attempt = new NpgsqlCommand("SELECT pg_try_advisory_xact_lock($1)", other, trying) { Parameters = { new() { Value = key } } };
        return !(bool)(await attempt.ExecuteScalarAsync(ct))!;
    }
}

public sealed class HttpInfluxSources : IInfluxSources
{
    public IInfluxHealth For(string url) => new HttpInfluxHealth(new BackupOptions
    {
        Directory = "",
        UploadsDirectory = "",
        InfluxUrl = url,
    });
}
