using System.IO.Compression;

namespace Infrastructure.Services.Restore;

/// <summary>
/// Replaces what is in the uploads folder. It is a mounted volume, so the folder stays and its contents
/// are moved: the old ones aside, the new ones in. Names starting with a dot aren't served and aren't touched.
/// </summary>
public sealed class UploadsSwap
{
    private const string Prefix = ".restore-";
    private static readonly HashSet<string> Images = new(StringComparer.OrdinalIgnoreCase) { ".jpg", ".jpeg", ".png", ".gif", ".webp" };

    private readonly string _root;

    public UploadsSwap(string root) => _root = Path.GetFullPath(root);

    private string Work(string id) => Path.Combine(_root, Prefix + id);
    private string New(string id) => Path.Combine(Work(id), "new");
    private string Old(string id) => Path.Combine(Work(id), "old");
    private string Marker(string id) => Path.Combine(Work(id), "old-is-aside");

    /// <summary>The path under uploads for a zip entry, or null when it isn't an image with a plain name.</summary>
    public static string? SafeName(string entry)
    {
        const string folder = "uploads/";
        if (!entry.StartsWith(folder, StringComparison.Ordinal)) return null;
        var name = entry[folder.Length..];
        if (name.Length == 0 || name.IndexOfAny(new[] { '\\', ':', '\0' }) >= 0) return null;
        var parts = name.Split('/');
        if (parts.Any(p => p.Length == 0 || p[0] == '.')) return null;
        return Images.Contains(Path.GetExtension(parts[^1])) ? name : null;
    }

    /// <summary>Lays the new files out. Returns how many entries were left out.</summary>
    public async Task<int> StageAsync(string id, IEnumerable<ZipArchiveEntry> entries, CancellationToken ct)
    {
        var target = New(id);
        Directory.CreateDirectory(target);
        var skipped = 0;
        foreach (var entry in entries)
        {
            var name = SafeName(entry.FullName);
            var path = name == null ? null : Path.GetFullPath(Path.Combine(target, name));
            if (path == null || !path.StartsWith(target + Path.DirectorySeparatorChar, StringComparison.Ordinal))
            {
                skipped++;
                continue;
            }
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            await using var source = entry.Open();
            await using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write);
            await source.CopyToAsync(file, ct);
        }
        return skipped;
    }

    public void Switch(string id)
    {
        Directory.CreateDirectory(Old(id));
        MoveContents(_root, Old(id));
        File.WriteAllText(Marker(id), "");
        MoveContents(New(id), _root);
    }

    /// <summary>Puts the old files back, wherever the switch got to. Safe to call again.</summary>
    public void Undo(string id)
    {
        if (File.Exists(Marker(id)))
        {
            Directory.CreateDirectory(New(id));
            MoveContents(_root, New(id));
            File.Delete(Marker(id));
        }
        if (Directory.Exists(Old(id))) MoveContents(Old(id), _root);
    }

    public void Remove(string id)
    {
        if (Directory.Exists(Work(id))) Directory.Delete(Work(id), recursive: true);
    }

    /// <summary>Ids of restores that left something here.</summary>
    public IReadOnlyList<string> Leftovers() =>
        !Directory.Exists(_root)
            ? Array.Empty<string>()
            : Directory.GetDirectories(_root, Prefix + "*").Select(d => Path.GetFileName(d)[Prefix.Length..]).ToList();

    private static void MoveContents(string from, string to)
    {
        var folder = new DirectoryInfo(from);
        if (!folder.Exists) return;
        foreach (var item in folder.GetFileSystemInfos().Where(i => !i.Name.StartsWith('.')))
        {
            var target = Path.Combine(to, item.Name);
            if (item is DirectoryInfo directory) directory.MoveTo(target);
            else ((FileInfo)item).MoveTo(target);
        }
    }
}
