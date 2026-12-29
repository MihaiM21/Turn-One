using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Application.DTOs;

namespace Infrastructure.Services.Backups;

public sealed class UploadRefusedException : Exception
{
    public UploadRefusedException(string message) : base(message) { }
}

/// <summary>What an uploaded zip holds, once it has been found to be what its manifest says.</summary>
public sealed record UploadedArchive(
    List<BackupPartDto> Parts, bool IsComplete, string? TurnOneVersion, bool HasDump, DateTimeOffset? CreatedAt);

/// <summary>Reads a zip somebody sent. Nothing in it is trusted, and nothing is written anywhere.</summary>
public static class UploadedArchiveCheck
{
    private const int MostEntries = 200_000;
    private const int LargestManifest = 16 * 1024 * 1024;
    private static readonly string[] PictureEndings = { ".jpg", ".jpeg", ".png", ".gif", ".webp" };
    private static readonly Regex Version = new(@"\A[0-9A-Za-z.+\-]{1,40}\z", RegexOptions.Compiled);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private sealed class Manifest
    {
        public string? TurnOneVersion { get; set; }
        public JsonElement CreatedAt { get; set; }
        public List<BackupPartDto?>? Parts { get; set; }
        public List<BackupFileEntry?>? Files { get; set; }
    }

    public static async Task<UploadedArchive> ReadAsync(string path, long? freeBytes, CancellationToken ct)
    {
        ZipArchive zip;
        try
        {
            zip = ZipFile.OpenRead(path);
        }
        catch (InvalidDataException)
        {
            throw new UploadRefusedException("That isn't a zip file that can be read.");
        }

        using (zip)
        {
            var entries = Entries(zip);
            if (!entries.TryGetValue("manifest.json", out var manifestEntry))
                throw new UploadRefusedException("That isn't a Turn One backup: it has no manifest.json.");
            var manifest = await ReadManifestAsync(manifestEntry, ct);

            var listed = new Dictionary<string, BackupFileEntry>(StringComparer.Ordinal);
            foreach (var file in manifest.Files!)
                if (file?.Path == null || file.Sha256 == null || !listed.TryAdd(file.Path, file))
                    throw new UploadRefusedException("Its manifest.json can't be read.");

            if (listed.Count != entries.Count - 1 || listed.Keys.Any(name => !entries.ContainsKey(name) || name == "manifest.json"))
                throw new UploadRefusedException("What is inside doesn't match its manifest.json.");

            long total = 0;
            var notPictures = 0;
            foreach (var (name, expected) in listed)
            {
                var entry = entries[name];
                if (entry.Length != expected.SizeBytes) throw Mismatch();
                total += Math.Max(0, expected.SizeBytes);
                if (freeBytes is { } free && total > free)
                    throw new UploadRefusedException("It unpacks to more than the server has room for.");

                var head = await VerifyAsync(entry, expected, ct);
                if (name.StartsWith("uploads/", StringComparison.Ordinal) && !IsPicture(name, head)) notPictures++;
            }

            if (notPictures > 0)
                throw new UploadRefusedException(
                    $"{notPictures} of its uploaded files aren't pictures Turn One accepts (.jpg, .jpeg, .png, .gif, .webp).");

            return Describe(manifest, entries);
        }
    }

    private static UploadRefusedException Mismatch() => new("A file inside doesn't match its manifest.json: it is damaged or was changed.");

    private static Dictionary<string, ZipArchiveEntry> Entries(ZipArchive zip)
    {
        IReadOnlyCollection<ZipArchiveEntry> all;
        try
        {
            all = zip.Entries;
        }
        catch (InvalidDataException)
        {
            throw new UploadRefusedException("That isn't a zip file that can be read.");
        }
        if (all.Count > MostEntries) throw new UploadRefusedException("It holds more files than a backup can.");

        var entries = new Dictionary<string, ZipArchiveEntry>(StringComparer.Ordinal);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var entry in all)
        {
            var name = entry.FullName;
            if (!IsAllowedName(name)) throw new UploadRefusedException("It holds a file a backup never has.");
            if (!seen.Add(name)) throw new UploadRefusedException("It holds the same file twice.");
            entries[name] = entry;
        }
        return entries;
    }

    public static bool IsAllowedName(string name)
    {
        if (name is "postgres.dump" or "manifest.json" or "RESTORE.txt") return true;
        var segments = name.Split('/');
        var isInflux = segments is ["influx", _];
        var isUpload = segments.Length is >= 2 and <= 12 && segments[0] == "uploads";
        return (isInflux || isUpload) && segments.Skip(1).All(IsPlain);
    }

    private static bool IsPlain(string segment) =>
        segment.Length is > 0 and <= 255
        && segment is not ("." or "..")
        && !segment.EndsWith('.') && !segment.EndsWith(' ')
        && !segment.Any(c => char.IsControl(c) || c is '\\' or ':');

    private static async Task<Manifest> ReadManifestAsync(ZipArchiveEntry entry, CancellationToken ct)
    {
        try
        {
            if (entry.Length > LargestManifest) throw new UploadRefusedException("Its manifest.json is far too big.");
            using var text = new MemoryStream();
            await using var source = entry.Open();
            var buffer = new byte[81920];
            int read;
            while ((read = await source.ReadAsync(buffer, ct)) > 0)
            {
                if (text.Length + read > LargestManifest) throw new UploadRefusedException("Its manifest.json is far too big.");
                text.Write(buffer, 0, read);
            }
            var manifest = JsonSerializer.Deserialize<Manifest>(text.ToArray(), Json);
            return manifest?.Files != null ? manifest : throw new UploadRefusedException("Its manifest.json can't be read.");
        }
        catch (Exception ex) when (ex is JsonException or InvalidDataException)
        {
            throw new UploadRefusedException("Its manifest.json can't be read.");
        }
    }

    /// <summary>Reads the whole entry, stopping as soon as it is bigger than announced. Returns its first bytes.</summary>
    private static async Task<byte[]> VerifyAsync(ZipArchiveEntry entry, BackupFileEntry expected, CancellationToken ct)
    {
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var head = new byte[12];
        var headLength = 0;
        long size = 0;
        try
        {
            await using var source = entry.Open();
            var buffer = new byte[81920];
            int read;
            while ((read = await source.ReadAsync(buffer, ct)) > 0)
            {
                size += read;
                if (size > expected.SizeBytes) throw Mismatch();
                hash.AppendData(buffer, 0, read);
                var take = Math.Min(read, head.Length - headLength);
                if (take > 0) Array.Copy(buffer, 0, head, headLength, take);
                headLength += Math.Max(0, take);
            }
        }
        catch (InvalidDataException)
        {
            throw Mismatch();
        }

        var sha256 = Convert.ToHexString(hash.GetHashAndReset());
        if (size != expected.SizeBytes || !sha256.Equals(expected.Sha256, StringComparison.OrdinalIgnoreCase)) throw Mismatch();
        return head[..headLength];
    }

    // Served to the public from wwwroot, so the name and the content both have to be a picture.
    private static bool IsPicture(string name, byte[] head)
    {
        ReadOnlySpan<byte> start = head;
        var isImage = start.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF })
            || start.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A })
            || start.StartsWith("GIF87a"u8) || start.StartsWith("GIF89a"u8)
            || (start.Length >= 12 && start.StartsWith("RIFF"u8) && start[8..].StartsWith("WEBP"u8));
        return isImage && PictureEndings.Contains(Path.GetExtension(name), StringComparer.OrdinalIgnoreCase);
    }

    // The manifest only says which parts were asked for; what is there is taken from the files.
    private static UploadedArchive Describe(Manifest manifest, Dictionary<string, ZipArchiveEntry> entries)
    {
        string StateIn(string id) => manifest.Parts!.FirstOrDefault(p => p?.Id == id)?.State ?? BackupStates.Skipped;
        if (manifest.Parts == null) throw new UploadRefusedException("Its manifest.json can't be read.");

        var parts = new List<BackupPartDto>();
        foreach (var id in BackupPartIds.All)
        {
            var files = entries.Values.Where(e => id == BackupPartIds.Postgres
                ? e.FullName == "postgres.dump"
                : e.FullName.StartsWith(id + "/", StringComparison.Ordinal)).ToList();
            var there = files.Count > 0 || (id == BackupPartIds.Uploads && StateIn(id) == BackupStates.Done);
            parts.Add(new BackupPartDto
            {
                Id = id,
                State = there ? BackupStates.Done : StateIn(id) == BackupStates.Skipped ? BackupStates.Skipped : BackupStates.Failed,
                SizeBytes = there ? files.Sum(f => f.Length) : null,
                Problem = there || StateIn(id) == BackupStates.Skipped ? null : "It isn't in the uploaded file.",
            });
        }
        if (parts.All(p => p.State != BackupStates.Done)) throw new UploadRefusedException("There is nothing to restore in it.");

        return new UploadedArchive(
            parts,
            parts.All(p => p.State != BackupStates.Failed),
            manifest.TurnOneVersion is { } version && Version.IsMatch(version) ? version : null,
            parts[0].State == BackupStates.Done,
            manifest.CreatedAt.ValueKind == JsonValueKind.String && manifest.CreatedAt.TryGetDateTimeOffset(out var made) ? made : null);
    }
}
