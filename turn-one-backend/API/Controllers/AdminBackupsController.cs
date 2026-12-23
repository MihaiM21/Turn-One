using System.Security.Claims;
using API.Security;
using Application.DTOs;
using Domain.Enums;
using Infrastructure;
using Infrastructure.Services.Backups;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

/// <summary>
/// Backups of every database and the uploaded files. An archive holds every account, so what makes,
/// hands out or removes one checks the role in the database, not only the one in the token.
/// </summary>
[ApiController]
[Route("api/admin/backups")]
[Authorize(Roles = "ADMIN")]
public class AdminBackupsController : ControllerBase
{
    private readonly BackupService _backups;
    private readonly BackupTickets _tickets;
    private readonly TurnOneDbContext _db;
    private readonly ILogger<AdminBackupsController> _logger;

    public AdminBackupsController(
        BackupService backups, BackupTickets tickets, TurnOneDbContext db, ILogger<AdminBackupsController> logger)
    {
        _backups = backups;
        _tickets = tickets;
        _db = db;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<BackupOverviewDto>> Overview(CancellationToken ct) => Ok(await _backups.GetOverviewAsync(ct));

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] CreateBackupRequest? request, CancellationToken ct)
    {
        var parts = request?.Parts == null
            ? BackupPartIds.All.ToList()
            : request.Parts.Select(p => p ?? "").Distinct().ToList();
        if (parts.Count == 0 || parts.Any(p => !BackupPartIds.All.Contains(p)))
            return BadRequest(new { message = "Choose what to back up: postgres, influx or uploads." });

        if (await CurrentAdminAsync(ct) is not { } admin) return NotAdmin();

        if (await _backups.WhyNoRoomAsync(parts, ct) is { } noRoom) return Conflict(new { message = noRoom });

        var backup = _backups.TryStart(parts, admin.Username);
        if (backup == null) return Conflict(new { message = "A backup is already being made." });

        _logger.LogInformation("Backup {BackupId} started by user {UserId}", backup.Id, admin.Id);
        return Accepted(backup);
    }

    [HttpPost("{id}/download")]
    [EnableRateLimiting(RateLimits.Auth)]
    public async Task<IActionResult> Download(string id, [FromBody] BackupDownloadRequest request, CancellationToken ct)
    {
        if (!BackupStore.IsId(id)) return NoSuchBackup();
        if (await CurrentAdminAsync(ct) is not { } admin) return NotAdmin();

        if (!PasswordMatches(request.Password, admin.Password))
        {
            _logger.LogWarning("Wrong password on a download of backup {BackupId} by user {UserId}", id, admin.Id);
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "That password isn't right." });
        }

        var backup = _backups.Find(id);
        if (backup == null) return NoSuchBackup();
        if (backup.State != BackupStates.Ready) return Conflict(new { message = "This backup isn't ready." });

        var ticket = _tickets.Issue(id, admin.Id);
        _logger.LogInformation("Backup {BackupId}: download asked for by user {UserId}", id, admin.Id);
        return Ok(new BackupDownloadLinkDto { Url = $"/api/admin/backups/download?ticket={ticket}" });
    }

    // Anonymous because a browser download can't send the token: the single-use ticket is the permission.
    [HttpGet("download")]
    [AllowAnonymous]
    public IActionResult DownloadWithTicket([FromQuery] string? ticket)
    {
        var redeemed = _tickets.Redeem(ticket);
        var zip = redeemed == null ? null : _backups.OpenZip(redeemed.BackupId);
        if (zip == null) return NotFound(new { message = "This download link has been used or has expired." });

        _logger.LogInformation("Backup {BackupId} downloaded by user {UserId}", redeemed!.BackupId, redeemed.UserId);
        Response.Headers.CacheControl = "no-store";
        return File(zip, "application/zip", $"turn-one-backup-{redeemed.BackupId}.zip");
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        if (!BackupStore.IsId(id)) return NoSuchBackup();
        if (await CurrentAdminAsync(ct) is not { } admin) return NotAdmin();

        switch (_backups.Delete(id))
        {
            case BackupDeleteResult.NotFound:
                return NoSuchBackup();
            case BackupDeleteResult.Running:
                return Conflict(new { message = "This backup is still being made." });
            default:
                _logger.LogInformation("Backup {BackupId} deleted by user {UserId}", id, admin.Id);
                return NoContent();
        }
    }

    private sealed record CurrentAdmin(Guid Id, string Username, string Password);

    private async Task<CurrentAdmin?> CurrentAdminAsync(CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return null;
        return await _db.Users.AsNoTracking()
            .Where(u => u.Id == userId && u.Role == Role.ADMIN)
            .Select(u => new CurrentAdmin(u.Id, u.Username, u.Password))
            .FirstOrDefaultAsync(ct);
    }

    private static bool PasswordMatches(string? given, string hash)
    {
        if (string.IsNullOrEmpty(given)) return false;
        try { return BCrypt.Net.BCrypt.Verify(given, hash); }
        catch (BCrypt.Net.SaltParseException) { return false; }
    }

    private ObjectResult NotAdmin() =>
        StatusCode(StatusCodes.Status403Forbidden, new { message = "Only an admin can do this." });

    private NotFoundObjectResult NoSuchBackup() => NotFound(new { message = "There is no such backup." });
}
