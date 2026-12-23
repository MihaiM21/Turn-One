using Domain.Entities;
using Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services.Restore;

/// <summary>Who restores can still sign in afterwards, with the same password, as an admin.</summary>
public static class AdminKeeper
{
    public static Task<User?> FindAsync(TurnOneDbContext db, Guid id, CancellationToken ct) =>
        db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);

    /// <param name="admin">Their row as it was before the data was replaced.</param>
    public static async Task KeepAsync(TurnOneDbContext db, User admin, CancellationToken ct)
    {
        var email = admin.Email.ToLower();
        var same = await db.Users.Where(u => u.Email.ToLower() == email).ToListAsync(ct);
        var account = same.FirstOrDefault(u => u.Email == admin.Email) ?? same.FirstOrDefault();

        if (account == null)
        {
            account = admin;
            account.Username = await FreeUsernameAsync(db, admin.Username, ct);
            if (await db.Users.AnyAsync(u => u.Id == admin.Id, ct)) account.Id = Guid.NewGuid();
            db.Users.Add(account);
        }

        account.Email = admin.Email;
        account.Password = admin.Password;
        account.Role = Role.ADMIN;
        account.IsEmailConfirmed = true;
        account.EmailConfirmationToken = null;
        account.EmailConfirmationTokenExpires = null;
        account.PasswordResetToken = null;
        account.PasswordResetTokenExpires = null;
        await db.SaveChangesAsync(ct);
    }

    private static async Task<string> FreeUsernameAsync(TurnOneDbContext db, string wanted, CancellationToken ct)
    {
        var name = wanted;
        for (var n = 2; await db.Users.AnyAsync(u => u.Username == name, ct); n++)
            name = $"{wanted}-{n}";
        return name;
    }
}
