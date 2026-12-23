namespace Infrastructure.Services.Backups;

public static class BackupFiles
{
    /// <summary>Every file under a folder. Links are listed, never followed.</summary>
    public static (List<FileInfo> Files, List<string> Links, List<string> Unreadable) Walk(string root)
    {
        var files = new List<FileInfo>();
        var links = new List<string>();
        var unreadable = new List<string>();
        var folders = new Stack<DirectoryInfo>();
        var top = new DirectoryInfo(root);
        if (top.Exists) folders.Push(top);

        while (folders.TryPop(out var folder))
        {
            try
            {
                foreach (var item in folder.EnumerateFileSystemInfos())
                {
                    if (item.LinkTarget != null) links.Add(Relative(root, item.FullName));
                    else if (item is DirectoryInfo child) folders.Push(child);
                    else files.Add((FileInfo)item);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                unreadable.Add(Relative(root, folder.FullName));
            }
        }

        files.Sort((a, b) => string.CompareOrdinal(a.FullName, b.FullName));
        return (files, links, unreadable);
    }

    public static string Relative(string root, string path) => Path.GetRelativePath(root, path).Replace('\\', '/');
}
