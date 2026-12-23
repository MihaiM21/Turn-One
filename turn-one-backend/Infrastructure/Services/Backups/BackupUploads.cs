namespace Infrastructure.Services.Backups;

public enum AppendResult { Appended, Unknown, Busy, WrongOffset, TooBig }

public sealed record FinishedUpload(string Id, string FileName);

/// <summary>The one file being sent in pieces. Each piece is written whole or not at all.</summary>
public sealed class BackupUploads
{
    public const int ChunkBytes = 16 * 1024 * 1024;
    public const int LargestChunk = 32 * 1024 * 1024;
    public const long LargestFile = 200L << 30;
    private static readonly TimeSpan Lifetime = TimeSpan.FromHours(24);

    private readonly BackupStore _store;
    private readonly TimeProvider _time;
    private readonly object _gate = new();
    private Upload? _current;

    public BackupUploads(BackupStore store, TimeProvider time)
    {
        _store = store;
        _time = time;
    }

    private sealed class Upload
    {
        public required string Id { get; init; }
        public required string FileName { get; init; }
        public required long Size { get; init; }
        public required DateTimeOffset StartedAt { get; init; }
        public long Received { get; set; }
        public bool Writing { get; set; }
        public bool Dropped { get; set; }
    }

    /// <summary>Starts a new file, replacing an unfinished one.</summary>
    public string Begin(string fileName, long sizeBytes)
    {
        lock (_gate)
        {
            Drop();
            _store.EnsureRoot();
            var now = _time.GetUtcNow();
            var id = BackupStore.NewId(now.UtcDateTime);
            File.Create(_store.UploadPath(id)).Dispose();
            _current = new Upload { Id = id, FileName = fileName, Size = sizeBytes, StartedAt = now };
            return id;
        }
    }

    public async Task<(AppendResult Result, long Received)> AppendAsync(string id, long offset, Stream body, CancellationToken ct)
    {
        Upload upload;
        lock (_gate)
        {
            SweepLocked();
            if (_current?.Id != id) return (AppendResult.Unknown, 0);
            upload = _current;
            if (upload.Writing) return (AppendResult.Busy, upload.Received);
            if (offset != upload.Received) return (AppendResult.WrongOffset, upload.Received);
            upload.Writing = true;
        }

        try
        {
            await using var file = new FileStream(_store.UploadPath(id), FileMode.Open, FileAccess.Write,
                FileShare.Read | FileShare.Delete, 81920, useAsync: true);
            // Whatever a broken earlier try left behind goes first.
            file.SetLength(offset);
            file.Position = offset;
            var whole = false;
            try
            {
                var buffer = new byte[81920];
                long chunk = 0;
                int read;
                while ((read = await body.ReadAsync(buffer, ct)) > 0)
                {
                    chunk += read;
                    if (chunk > LargestChunk || offset + chunk > upload.Size) return (AppendResult.TooBig, offset);
                    await file.WriteAsync(buffer.AsMemory(0, read), ct);
                }
                await file.FlushAsync(ct);
                whole = true;
                upload.Received = offset + chunk;
                return upload.Dropped ? (AppendResult.Unknown, 0) : (AppendResult.Appended, upload.Received);
            }
            finally
            {
                if (!whole) file.SetLength(offset);
            }
        }
        catch (Exception ex) when (ex is FileNotFoundException or DirectoryNotFoundException)
        {
            return (AppendResult.Unknown, 0);
        }
        finally
        {
            lock (_gate) upload.Writing = false;
        }
    }

    /// <summary>Null when there is no such upload; else whether all of it has arrived, and if so it is handed over.</summary>
    public FinishedUpload? TakeFinished(string id, out bool isMissingBytes)
    {
        lock (_gate)
        {
            isMissingBytes = false;
            if (_current?.Id != id) return null;
            isMissingBytes = _current.Writing || _current.Received != _current.Size;
            if (isMissingBytes) return null;
            var finished = new FinishedUpload(_current.Id, _current.FileName);
            _current = null;
            return finished;
        }
    }

    public bool Cancel(string id)
    {
        lock (_gate)
        {
            if (_current?.Id != id) return false;
            Drop();
            return true;
        }
    }

    public void Sweep()
    {
        lock (_gate) SweepLocked();
    }

    private void SweepLocked()
    {
        if (_current != null && _time.GetUtcNow() - _current.StartedAt >= Lifetime) Drop();
    }

    private void Drop()
    {
        if (_current == null) return;
        _current.Dropped = true;
        File.Delete(_store.UploadPath(_current.Id));
        _current = null;
    }
}
