using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Application.DTOs;

namespace Infrastructure.Services.Backups;

/// <summary>Backups are described by the files beside them: a table would be inside the backup it describes.</summary>
public sealed class BackupStore
{
    private static readonly Regex IdPattern = new(@"\A[0-9]{8}-[0-9]{6}-[0-9a-f]{4}\z", RegexOptions.Compiled);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    private readonly object _gate = new();

    public BackupStore(BackupOptions options) => Root = Path.GetFullPath(options.Directory);

    public string Root { get; }

    public static bool IsId(string? id) => id != null && IdPattern.IsMatch(id);

    public static string NewId(DateTime utc) =>
        $"{utc:yyyyMMdd-HHmmss}-{Convert.ToHexString(RandomNumberGenerator.GetBytes(2)).ToLowerInvariant()}";

    public string ZipPath(string id) => PathOf(id, ".zip");
    public string PartialPath(string id) => PathOf(id, ".zip.partial");
    public string TempPath(string id) => PathOf(id, ".tmp");
    public string UploadPath(string id) => PathOf(id, ".upload");
    private string SidecarPath(string id) => PathOf(id, ".json");

    private string PathOf(string id, string suffix) =>
        IsId(id) ? Path.Combine(Root, id + suffix) : throw new ArgumentException("Not a backup id.", nameof(id));

    public void EnsureRoot()
    {
        if (OperatingSystem.IsWindows()) Directory.CreateDirectory(Root);
        else Directory.CreateDirectory(Root, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
    }

    public BackupDto? Find(string id)
    {
        if (!IsId(id)) return null;
        lock (_gate) return Read(SidecarPath(id));
    }

    /// <summary>Newest first.</summary>
    public List<BackupDto> List()
    {
        lock (_gate)
        {
            if (!Directory.Exists(Root)) return new List<BackupDto>();
            return Directory.EnumerateFiles(Root, "*.json")
                .Where(path => IsId(Path.GetFileNameWithoutExtension(path)))
                .Select(Read)
                .OfType<BackupDto>()
                .OrderByDescending(b => b.CreatedAt)
                .ThenByDescending(b => b.Id, StringComparer.Ordinal)
                .ToList();
        }
    }

    public void Save(BackupDto backup)
    {
        Describe(backup);
        lock (_gate)
        {
            var path = SidecarPath(backup.Id);
            File.WriteAllText(path + ".new", JsonSerializer.Serialize(backup, Json));
            File.Move(path + ".new", path, overwrite: true);
        }
    }

    public void Delete(string id)
    {
        lock (_gate)
        {
            RemoveLeftovers(id);
            File.Delete(ZipPath(id));
            File.Delete(SidecarPath(id));
        }
    }

    public void RemoveLeftovers(string id)
    {
        File.Delete(PartialPath(id));
        File.Delete(UploadPath(id));
        File.Delete(SidecarPath(id) + ".new");
        if (Directory.Exists(TempPath(id))) Directory.Delete(TempPath(id), recursive: true);
    }

    /// <summary>Ids that have a partial zip or a temporary folder.</summary>
    public IEnumerable<string> IdsWithLeftovers() =>
        !Directory.Exists(Root)
            ? Enumerable.Empty<string>()
            : Directory.EnumerateFileSystemEntries(Root)
                .Select(path => Path.GetFileName(path))
                .Where(name => name.EndsWith(".zip.partial", StringComparison.Ordinal) || name.EndsWith(".tmp", StringComparison.Ordinal)
                    || name.EndsWith(".upload", StringComparison.Ordinal))
                .Select(name => name[..name.IndexOf('.')])
                .Where(IsId)
                .ToList();

    /// <summary>
    /// Says whether it can be restored. One made here can by construction; an uploaded or copied one keeps what
    /// checking it found.
    /// </summary>
    private static void Describe(BackupDto backup)
    {
        // An uploaded file keeps what its manifest said; everything else was read when the record was made.
        if (backup.Origin != BackupOrigins.Uploaded) backup.DataFrom = backup.CreatedAt;

        BackupRestoreDto No(string problem) => new() { IsPossible = false, Problem = problem };
        if (backup.State != BackupStates.Ready)
            backup.Restore = No(backup.State switch
            {
                BackupStates.Checking => "It is still being checked.",
                BackupStates.Running => "It is still being made.",
                _ => "It failed, so there is nothing to restore.",
            });
        else if (backup.Origin is BackupOrigins.Made or BackupOrigins.BeforeRestore)
            backup.Restore = backup.Parts.Any(p => p.State == BackupStates.Done)
                ? new BackupRestoreDto { IsPossible = true }
                : No("There is nothing to restore in it.");
    }

    private static BackupDto? Read(string path)
    {
        try
        {
            if (!File.Exists(path)) return null;
            var backup = JsonSerializer.Deserialize<BackupDto>(File.ReadAllText(path), Json);
            // The id is used in paths, so it has to be the file's own.
            if (backup?.Id != Path.GetFileNameWithoutExtension(path)) return null;
            Describe(backup);
            return backup;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            return null;
        }
    }
}
