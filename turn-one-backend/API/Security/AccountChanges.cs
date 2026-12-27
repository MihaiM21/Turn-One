using Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace API.Security;

/// <summary>
/// Tells <see cref="AccountLookup"/> when an account's plan, role or password changes, or the account goes,
/// wherever in the code that happens. One per <see cref="DbContext"/>.
/// </summary>
public sealed class AccountChanges : SaveChangesInterceptor
{
    private readonly AccountLookup _accounts;
    private readonly List<Guid> _changed = new();

    public AccountChanges(AccountLookup accounts)
    {
        _accounts = accounts;
    }

    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        Note(eventData.Context);
        return result;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        Note(eventData.Context);
        return ValueTask.FromResult(result);
    }

    public override int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        Forget();
        return result;
    }

    public override ValueTask<int> SavedChangesAsync(SaveChangesCompletedEventData eventData, int result, CancellationToken cancellationToken = default)
    {
        Forget();
        return ValueTask.FromResult(result);
    }

    private void Note(DbContext? context)
    {
        // Also clears what a save that failed left behind.
        _changed.Clear();
        if (context == null) return;
        foreach (var entry in context.ChangeTracker.Entries<User>())
        {
            var matters = entry.State == EntityState.Deleted
                || entry.State == EntityState.Modified
                && (entry.Property(u => u.Role).IsModified || entry.Property(u => u.Plan).IsModified || entry.Property(u => u.SessionVersion).IsModified);
            if (matters) _changed.Add(entry.Entity.Id);
        }
    }

    private void Forget()
    {
        foreach (var id in _changed) _accounts.Forget(id);
        _changed.Clear();
    }
}
