using System.Security.Claims;
using Domain.Enums;
using Infrastructure;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

/// <summary>Who is asking, as the database knows them now: the role in the token can be old.</summary>
public abstract class BackupControllerBase : ControllerBase
{
    private readonly TurnOneDbContext _db;

    protected BackupControllerBase(TurnOneDbContext db) => _db = db;

    protected sealed record CurrentAdmin(Guid Id, string Username, string Password);

    protected async Task<CurrentAdmin?> CurrentAdminAsync(CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return null;
        return await _db.Users.AsNoTracking()
            .Where(u => u.Id == userId && u.Role == Role.ADMIN)
            .Select(u => new CurrentAdmin(u.Id, u.Username, u.Password))
            .FirstOrDefaultAsync(ct);
    }

    protected static bool PasswordMatches(string? given, string hash)
    {
        if (string.IsNullOrEmpty(given)) return false;
        try { return BCrypt.Net.BCrypt.Verify(given, hash); }
        catch (BCrypt.Net.SaltParseException) { return false; }
    }

    protected ObjectResult NotAdmin() =>
        StatusCode(StatusCodes.Status403Forbidden, new { message = "Only an admin can do this." });

    protected ObjectResult WrongPassword() =>
        StatusCode(StatusCodes.Status403Forbidden, new { message = "That password isn't right." });

    protected ConflictObjectResult Busy() =>
        Conflict(new { message = "Something else is running. Try again when it has finished." });
}
