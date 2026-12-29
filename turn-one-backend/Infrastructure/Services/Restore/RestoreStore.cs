using System.Globalization;
using System.Text.Json;
using Application.DTOs;

namespace Infrastructure.Services.Restore;

/// <summary>The last restore and how far it got, so a restart knows how it ended.</summary>
public sealed class RestoreRecord
{
    public RestoreJobDto Job { get; set; } = new();
    public Guid StartedBy { get; set; }
    /// <summary>The new data is the data; what is left is removing the old.</summary>
    public bool Committed { get; set; }
    public bool RawSwitchStarted { get; set; }
    /// <summary>Buckets the server didn't have before, which going back has to take away again.</summary>
    public List<string> AddedBuckets { get; set; } = new();
}

/// <summary>Kept in files beside the backups: the database is what gets replaced.</summary>
public sealed class RestoreStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private readonly string _root;
    private readonly object _lock = new();
    private DateTime? _tokensValidFrom;

    public RestoreStore(string root)
    {
        _root = root;
        _tokensValidFrom = ReadTokensValidFrom();
    }

    private string RecordPath => Path.Combine(_root, "restore-job.json");
    private string TokensPath => Path.Combine(_root, "restore-tokens");

    public RestoreRecord? Read()
    {
        lock (_lock)
        {
            try
            {
                return File.Exists(RecordPath) ? JsonSerializer.Deserialize<RestoreRecord>(File.ReadAllText(RecordPath), Json) : null;
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
            {
                return null;
            }
        }
    }

    /// <summary>Another server may have restored since this one was made.</summary>
    public RestoreRecord? Reload()
    {
        lock (_lock) _tokensValidFrom = ReadTokensValidFrom();
        return Read();
    }

    public void Save(RestoreRecord record)
    {
        lock (_lock) Write(RecordPath, JsonSerializer.Serialize(record, Json));
    }

    /// <summary>Tokens issued before this moment are for data that was replaced.</summary>
    public void RejectTokensBefore(DateTime utc)
    {
        // Tokens carry whole seconds.
        var from = new DateTime(utc.Ticks - utc.Ticks % TimeSpan.TicksPerSecond, DateTimeKind.Utc);
        lock (_lock)
        {
            Write(TokensPath, from.ToString("O", CultureInfo.InvariantCulture));
            _tokensValidFrom = from;
        }
    }

    public DateTime? TokensValidFrom
    {
        get { lock (_lock) return _tokensValidFrom; }
    }

    public bool IsTokenTooOld(DateTime issuedUtc)
    {
        lock (_lock) return _tokensValidFrom is { } from && issuedUtc < from;
    }

    private DateTime? ReadTokensValidFrom()
    {
        try
        {
            return File.Exists(TokensPath)
                && DateTime.TryParse(File.ReadAllText(TokensPath), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var at)
                    ? at
                    : null;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    private void Write(string path, string text)
    {
        Directory.CreateDirectory(_root);
        using (var file = new FileStream(path + ".new", FileMode.Create, FileAccess.Write))
        {
            file.Write(System.Text.Encoding.UTF8.GetBytes(text));
            file.Flush(flushToDisk: true);
        }
        File.Move(path + ".new", path, overwrite: true);
    }
}
