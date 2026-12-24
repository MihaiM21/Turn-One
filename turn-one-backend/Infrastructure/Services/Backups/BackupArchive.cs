using System.IO.Compression;
using System.Security.Cryptography;

namespace Infrastructure.Services.Backups;

/// <summary>The zip itself can't be written (disk full, mostly): the whole backup fails, not one part.</summary>
public sealed class BackupWriteException : IOException
{
    public BackupWriteException(Exception inner) : base("The backup file could not be written.", inner) { }
}

public sealed record BackupFileEntry(string Path, long SizeBytes, string Sha256);

/// <summary>Writes entries uncompressed and records the size and SHA-256 of each.</summary>
public sealed class BackupArchive : IDisposable
{
    private readonly ZipArchive _zip;
    private readonly List<BackupFileEntry> _files = new();

    public BackupArchive(Stream destination) => _zip = new ZipArchive(destination, ZipArchiveMode.Create, leaveOpen: true);

    public IReadOnlyList<BackupFileEntry> Files => _files;

    public async Task<long> AddAsync(string path, Func<Stream, Task> write, DateTime? modified = null)
    {
        var entry = _zip.CreateEntry(path, CompressionLevel.NoCompression);
        if (modified is { Year: >= 1980 and <= 2107 } at) entry.LastWriteTime = at;

        Stream target;
        try { target = entry.Open(); }
        catch (IOException ex) { throw new BackupWriteException(ex); }

        using var hashing = new HashingStream(target);
        try
        {
            await write(hashing);
        }
        finally
        {
            try { target.Dispose(); }
            catch (IOException ex) { throw new BackupWriteException(ex); }
        }

        _files.Add(new BackupFileEntry(path, hashing.Written, hashing.Hash()));
        return hashing.Written;
    }

    public void Dispose() => _zip.Dispose();

    private sealed class HashingStream : Stream
    {
        private readonly Stream _inner;
        private readonly IncrementalHash _hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);

        public HashingStream(Stream inner) => _inner = inner;

        public long Written { get; private set; }
        public string Hash() => Convert.ToHexString(_hash.GetCurrentHash()).ToLowerInvariant();

        public override bool CanRead => false;
        public override bool CanSeek => false;
        public override bool CanWrite => true;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => Written; set => throw new NotSupportedException(); }

        public override void Write(byte[] buffer, int offset, int count) => Write(buffer.AsSpan(offset, count));

        public override void Write(ReadOnlySpan<byte> buffer)
        {
            _hash.AppendData(buffer);
            try { _inner.Write(buffer); }
            catch (IOException ex) { throw new BackupWriteException(ex); }
            Written += buffer.Length;
        }

        public override async ValueTask WriteAsync(ReadOnlyMemory<byte> buffer, CancellationToken ct = default)
        {
            _hash.AppendData(buffer.Span);
            try { await _inner.WriteAsync(buffer, ct); }
            catch (IOException ex) { throw new BackupWriteException(ex); }
            Written += buffer.Length;
        }

        public override Task WriteAsync(byte[] buffer, int offset, int count, CancellationToken ct) =>
            WriteAsync(buffer.AsMemory(offset, count), ct).AsTask();

        public override void Flush() => _inner.Flush();
        public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            if (disposing) _hash.Dispose();
            base.Dispose(disposing);
        }
    }
}
