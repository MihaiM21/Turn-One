namespace Infrastructure.Services.Backups;

public class BackupOptions
{
    public const int DefaultKeep = 5;

    public required string Directory { get; init; }
    public required string UploadsDirectory { get; init; }
    public int Keep { get; init; } = DefaultKeep;
    public string PgDumpPath { get; init; } = "pg_dump";
    public string InfluxPath { get; init; } = "influx";
    public string ConnectionString { get; init; } = "";
    public string InfluxUrl { get; init; } = "http://localhost:8086";
    public string InfluxToken { get; init; } = "";
}
