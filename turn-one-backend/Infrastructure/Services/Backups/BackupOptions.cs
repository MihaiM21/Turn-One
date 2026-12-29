namespace Infrastructure.Services.Backups;

public class BackupOptions
{
    public const int DefaultKeep = 5;

    public required string Directory { get; init; }
    public required string UploadsDirectory { get; init; }
    public int Keep { get; init; } = DefaultKeep;
    public TimeSpan PartTimeout { get; init; } = TimeSpan.FromMinutes(120);
    /// <summary>Free bytes where a folder is, or null when that can't be told.</summary>
    public Func<string, long?> FreeSpace { get; init; } = DriveFreeSpace;
    public string PgDumpPath { get; init; } = "pg_dump";
    /// <summary>Folders that each hold one major version's client tools, besides <see cref="PgDumpPath"/>.</summary>
    public IReadOnlyList<string> PgToolsDirectories { get; init; } = Array.Empty<string>();
    public string InfluxPath { get; init; } = "influx";
    public string ConnectionString { get; init; } = "";
    public string InfluxUrl { get; init; } = "http://localhost:8086";
    public string InfluxToken { get; init; } = "";

    private static long? DriveFreeSpace(string folder)
    {
        try
        {
            var path = folder;
            while (!System.IO.Directory.Exists(path) && Path.GetDirectoryName(path) is { } parent) path = parent;
            return new DriveInfo(path).AvailableFreeSpace;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or ArgumentException)
        {
            return null;
        }
    }
}
