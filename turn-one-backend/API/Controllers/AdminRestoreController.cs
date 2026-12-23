using System.Security.Claims;
using API.Security;
using Application.DTOs;
using Domain.Enums;
using Infrastructure;
using Infrastructure.Services.Restore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

/// <summary>Restoring a backup into this server. It replaces the data, so it asks for the password again.</summary>
[ApiController]
[Route("api/admin/backups")]
[Authorize(Roles = "ADMIN")]
public class AdminRestoreController : ControllerBase
{
    private readonly RestoreService _restores;
    private readonly TurnOneDbContext _db;
    private readonly ILogger<AdminRestoreController> _logger;

    public AdminRestoreController(RestoreService restores, TurnOneDbContext db, ILogger<AdminRestoreController> logger)
    {
        _restores = restores;
        _db = db;
        _logger = logger;
    }

    [HttpPost("{id}/restore")]
    [EnableRateLimiting(RateLimits.Auth)]
    public async Task<IActionResult> Restore(string id, [FromBody] RestoreRequest request, CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return NotAdmin();
        var admin = await _db.Users.AsNoTracking()
            .Where(u => u.Id == userId && u.Role == Role.ADMIN)
            .Select(u => new { u.Username, u.Password })
            .FirstOrDefaultAsync(ct);
        if (admin == null) return NotAdmin();

        if (!PasswordMatches(request.Password, admin.Password))
        {
            _logger.LogWarning("Wrong password on a restore by user {UserId}", userId);
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "That password isn't right." });
        }

        var parts = (request.Parts ?? new()).Select(p => p ?? "").Distinct().ToList();
        var started = _restores.Start(id, parts, request.SafetyBackup ?? true, userId, admin.Username);
        var problem = new { message = started.Problem };
        return started.Outcome switch
        {
            RestoreStartOutcome.Accepted => Accepted(started.Job),
            RestoreStartOutcome.NotFound => NotFound(problem),
            RestoreStartOutcome.BadParts => BadRequest(problem),
            _ => Conflict(problem),
        };
    }

    // Anonymous because signing in may not work half way. The id can't be guessed, and the request is
    // kept away from the database (MaintenanceMiddleware).
    [HttpGet("restores/{jobId}")]
    [AllowAnonymous]
    public IActionResult Status(string jobId)
    {
        Response.Headers.CacheControl = "no-store";
        return _restores.Find(jobId) is { } job ? Ok(job) : NotFound(new { message = "There is no such restore." });
    }

    [HttpGet("restores/latest")]
    public IActionResult Latest() => _restores.Latest() is { } job ? Ok(job) : NoContent();

    private static bool PasswordMatches(string? given, string hash)
    {
        if (string.IsNullOrEmpty(given)) return false;
        try { return BCrypt.Net.BCrypt.Verify(given, hash); }
        catch (BCrypt.Net.SaltParseException) { return false; }
    }

    private ObjectResult NotAdmin() =>
        StatusCode(StatusCodes.Status403Forbidden, new { message = "Only an admin can do this." });
}
