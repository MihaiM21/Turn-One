using API.Security;
using Application.DTOs;
using Infrastructure;
using Infrastructure.Services.Backups;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace API.Controllers;

/// <summary>Bringing backups in: a file sent in pieces, or a copy of another database. Neither changes what is here.</summary>
[ApiController]
[Route("api/admin/backups")]
[Authorize(Roles = "ADMIN")]
public class AdminBackupUploadsController : BackupControllerBase
{
    private readonly BackupService _backups;
    private readonly BackupUploads _uploads;
    private readonly ILogger<AdminBackupUploadsController> _logger;

    public AdminBackupUploadsController(
        BackupService backups, BackupUploads uploads, TurnOneDbContext db, ILogger<AdminBackupUploadsController> logger)
        : base(db)
    {
        _backups = backups;
        _uploads = uploads;
        _logger = logger;
    }

    [HttpPost("uploads")]
    public async Task<IActionResult> Start([FromBody] StartUploadRequest request, CancellationToken ct)
    {
        // Only ever shown, never a path; the folders a browser may have sent are dropped.
        var name = new string((request.FileName ?? "").Split('/', '\\')[^1].Where(c => !char.IsControl(c)).ToArray()).Trim();
        if (name.Length is 0 or > 200 || !name.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
            return BadRequest(new { message = "Choose a .zip file made by Turn One." });
        if (request.SizeBytes is not { } size || size < 1 || size > BackupUploads.LargestFile)
            return BadRequest(new { message = "The file has to be between 1 byte and 200 GB." });

        if (await CurrentAdminAsync(ct) is not { } admin) return NotAdmin();
        if (_backups.WhyNoUpload(size) is { } why) return Conflict(new { message = why });

        var id = _uploads.Begin(name, size);
        _logger.LogInformation("Backup {BackupId}: upload of {SizeBytes} bytes started by user {UserId}", id, size, admin.Id);
        return StatusCode(StatusCodes.Status201Created, new StartedUploadDto { Id = id, ChunkBytes = BackupUploads.ChunkBytes });
    }

    [HttpPut("uploads/{id}")]
    [RequestSizeLimit(BackupUploads.LargestChunk)]
    public async Task<IActionResult> Append(string id, [FromQuery] long? offset, CancellationToken ct)
    {
        if (!BackupStore.IsId(id)) return NoSuchUpload();
        if (await CurrentAdminAsync(ct) is null) return NotAdmin();
        if (offset is not >= 0) return BadRequest(new { message = "Say where this piece starts (offset)." });
        if (Request.ContentLength > BackupUploads.LargestChunk) return TooBig();

        try
        {
            var (result, received) = await _uploads.AppendAsync(id, offset.Value, Request.Body, ct);
            return result switch
            {
                AppendResult.Appended => Ok(new { receivedBytes = received }),
                AppendResult.Unknown => NoSuchUpload(),
                AppendResult.TooBig => TooBig(),
                AppendResult.Busy => Conflict(new { message = "Another piece is being written.", receivedBytes = received }),
                _ => Conflict(new { message = "That isn't where the upload stopped.", receivedBytes = received }),
            };
        }
        catch (BadHttpRequestException ex) when (ex.StatusCode == StatusCodes.Status413PayloadTooLarge)
        {
            return TooBig();
        }
        catch (IOException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Backup {BackupId}: a piece of the upload could not be written", id);
            return StatusCode(StatusCodes.Status500InternalServerError, new { message = "That piece could not be written. Send it again." });
        }
    }

    [HttpPost("uploads/{id}/finish")]
    public async Task<IActionResult> Finish(string id, CancellationToken ct)
    {
        if (!BackupStore.IsId(id)) return NoSuchUpload();
        if (await CurrentAdminAsync(ct) is not { } admin) return NotAdmin();

        var (result, backup) = _backups.FinishUpload(id, admin.Username);
        switch (result)
        {
            case FinishUploadResult.Unknown: return NoSuchUpload();
            case FinishUploadResult.MissingBytes: return Conflict(new { message = "Not all of the file has arrived." });
            case FinishUploadResult.Busy: return Busy();
            default:
                _logger.LogInformation("Backup {BackupId}: upload finished by user {UserId}", id, admin.Id);
                return Accepted(backup);
        }
    }

    [HttpDelete("uploads/{id}")]
    public async Task<IActionResult> Cancel(string id, CancellationToken ct)
    {
        if (!BackupStore.IsId(id)) return NoSuchUpload();
        if (await CurrentAdminAsync(ct) is null) return NotAdmin();
        return _uploads.Cancel(id) ? NoContent() : NoSuchUpload();
    }

    [HttpPost("copy")]
    [EnableRateLimiting(RateLimits.Auth)]
    public async Task<IActionResult> Copy([FromBody] CopyBackupRequest request, CancellationToken ct)
    {
        if (BackupService.WhyNotCopyFields(request) is { } invalid) return BadRequest(new { message = invalid });
        if (await CurrentAdminAsync(ct) is not { } admin) return NotAdmin();
        if (!PasswordMatches(request.Password, admin.Password))
        {
            _logger.LogWarning("Wrong password on a database copy by user {UserId}", admin.Id);
            return WrongPassword();
        }
        if (_backups.IsBusy) return Busy();

        var (plan, refused, noRoom) = await _backups.PrepareCopyAsync(request, ct);
        if (noRoom != null) return Conflict(new { message = noRoom });
        if (plan == null) return BadRequest(new { message = refused });

        var backup = _backups.TryStartCopy(plan, admin.Username);
        if (backup == null) return Busy();

        _logger.LogInformation("Backup {BackupId}: copy of another database started by user {UserId}", backup.Id, admin.Id);
        return Accepted(backup);
    }

    private NotFoundObjectResult NoSuchUpload() => NotFound(new { message = "There is no such upload." });

    private ObjectResult TooBig() =>
        StatusCode(StatusCodes.Status413PayloadTooLarge, new { message = "That is more than the upload announced, or than one piece may be." });
}
