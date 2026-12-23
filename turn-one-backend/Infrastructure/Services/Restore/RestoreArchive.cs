using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;

namespace Infrastructure.Services.Restore;

/// <summary>A backup zip that isn't what its manifest says. The message is shown.</summary>
public sealed class RestoreRefusedException : Exception
{
    public RestoreRefusedException(string message) : base(message) { }
}

public sealed record ArchiveManifest(
    IReadOnlyList<ArchiveFile> Files,
    IReadOnlyDictionary<string, long>? RowsPerTable,
    string? PgDumpVersion);

public sealed record ArchiveFile(string Path, long SizeBytes, string Sha256);

public static class RestoreArchive
{
    public const string Dump = "postgres.dump";
    public const string InfluxFolder = "influx/";
    public const string UploadsFolder = "uploads/";
    private const string ManifestName = "manifest.json";

    private sealed class Raw
    {
        public List<ArchiveFile>? Files { get; set; }
        public RawPostgres? Postgres { get; set; }
    }

    private sealed class RawPostgres
    {
        public Dictionary<string, long>? RowsPerTable { get; set; }
        public string? PgDumpVersion { get; set; }
    }

    /// <summary>Reads every entry and compares it with the manifest.</summary>
    public static async Task<ArchiveManifest> CheckAsync(ZipArchive zip, CancellationToken ct)
    {
        var manifestEntry = zip.GetEntry(ManifestName)
            ?? throw new RestoreRefusedException("The backup has no manifest.");
        Raw? raw;
        await using (var stream = manifestEntry.Open())
        {
            try { raw = await JsonSerializer.DeserializeAsync<Raw>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web), ct); }
            catch (JsonException) { throw new RestoreRefusedException("The backup's manifest can't be read."); }
        }
        if (raw?.Files == null || raw.Files.Any(f => f?.Path == null || f.Sha256 == null))
            throw new RestoreRefusedException("The backup's manifest lists no files.");

        var listed = new Dictionary<string, ArchiveFile>(StringComparer.Ordinal);
        foreach (var file in raw.Files)
            if (!listed.TryAdd(file.Path, file))
                throw new RestoreRefusedException("The backup's manifest lists a file twice.");

        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var entry in zip.Entries)
        {
            if (entry.FullName == ManifestName) continue;
            if (!listed.TryGetValue(entry.FullName, out var expected) || !seen.Add(entry.FullName))
                throw new RestoreRefusedException("The backup holds a file its manifest doesn't list.");

            await using var stream = entry.Open();
            var hash = Convert.ToHexString(await SHA256.HashDataAsync(stream, ct));
            if (entry.Length != expected.SizeBytes || !hash.Equals(expected.Sha256, StringComparison.OrdinalIgnoreCase))
                throw new RestoreRefusedException("The backup is damaged: a file in it doesn't match the manifest.");
        }
        if (seen.Count != listed.Count)
            throw new RestoreRefusedException("The backup is damaged: a file the manifest lists is missing.");

        return new ArchiveManifest(raw.Files, raw.Postgres?.RowsPerTable, raw.Postgres?.PgDumpVersion);
    }

    public static async Task ExtractAsync(ZipArchiveEntry entry, string path, CancellationToken ct)
    {
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        await using var source = entry.Open();
        await using var file = new FileStream(path, FileMode.Create, FileAccess.Write);
        await source.CopyToAsync(file, ct);
    }

    /// <summary>The InfluxDB files into one flat folder, which is how <c>influx backup</c> writes them.</summary>
    public static async Task ExtractInfluxAsync(ZipArchive zip, string folder, CancellationToken ct)
    {
        Directory.CreateDirectory(folder);
        foreach (var entry in zip.Entries.Where(e => e.FullName.StartsWith(InfluxFolder, StringComparison.Ordinal)))
        {
            var name = entry.FullName[InfluxFolder.Length..];
            if (name.Length == 0 || name.StartsWith('.') || name.IndexOfAny(new[] { '/', '\\', ':' }) >= 0)
                throw new RestoreRefusedException("The InfluxDB part of the backup holds an unexpected file name.");
            await ExtractAsync(entry, System.IO.Path.Combine(folder, name), ct);
        }
    }
}
