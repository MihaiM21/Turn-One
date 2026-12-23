using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Infrastructure.Services.Backups;

public sealed record BackupTicket(string BackupId, Guid UserId, DateTimeOffset ExpiresAt);

/// <summary>Single-use download permissions, in memory, only their hashes kept.</summary>
public sealed class BackupTickets
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromSeconds(60);

    private readonly ConcurrentDictionary<string, BackupTicket> _tickets = new();
    private readonly TimeProvider _time;

    public BackupTickets(TimeProvider time) => _time = time;

    public string Issue(string backupId, Guid userId)
    {
        var now = _time.GetUtcNow();
        foreach (var (key, old) in _tickets)
            if (old.ExpiresAt <= now) _tickets.TryRemove(key, out _);

        var ticket = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        _tickets[Hash(ticket)] = new BackupTicket(backupId, userId, now + Lifetime);
        return ticket;
    }

    public BackupTicket? Redeem(string? ticket)
    {
        if (string.IsNullOrEmpty(ticket) || !_tickets.TryRemove(Hash(ticket), out var found)) return null;
        return found.ExpiresAt > _time.GetUtcNow() ? found : null;
    }

    private static string Hash(string ticket) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(ticket)));
}
