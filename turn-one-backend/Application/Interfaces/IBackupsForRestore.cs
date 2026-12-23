using Application.DTOs;

namespace Application.Interfaces;

/// <summary>What restoring needs from backups. While it holds the reservation nothing else touches them.</summary>
public interface IBackupsForRestore
{
    BackupDto? Find(string id);

    /// <summary>The finished zip, or null.</summary>
    FileStream? OpenZip(string id);

    /// <summary>Null while a backup is being made, copied or checked. Dispose it to let go.</summary>
    IDisposable? TryReserve();

    /// <summary>A backup of what is here now, made at once, under a reservation that is already held.</summary>
    Task<BackupDto> MakeSafetyBackupAsync(IReadOnlyCollection<string> parts, string createdBy, CancellationToken ct);

    /// <summary>Removes a safety backup that turned out to be a copy of the present.</summary>
    void DiscardSafetyBackup(string id);
}
