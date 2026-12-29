using System.Security.Claims;
using API.Security;
using Application.DTOs;
using Application.Interfaces;
using Domain.Enums;
using Infrastructure;
using Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class UserController : ControllerBase
{
    private readonly IUserService _userService;
    private readonly IAuthService _authService;
    private readonly TurnOneDbContext _context;

    public UserController(IUserService userService, IAuthService authService, TurnOneDbContext context)
    {
        _userService = userService;
        _authService = authService;
        _context = context;
    }

    [Authorize]
    [HttpPut("update-profile")]
    [EnableRateLimiting(RateLimits.Profile)]
    public async Task<ActionResult> UpdateUsername([FromBody] UpdatedUserDto dto)
    {
        var userId = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrEmpty(userId))
        {
            return Unauthorized();
        }

        bool result;
        try
        {
            result = await _userService.UpdateUserProfile(userId, dto);
        }
        catch (ProfileRefusedException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
        if (!result)
        {
            return BadRequest(new { Message = "Failed to update user profile." });
        }

        return NoContent();
    }

    public record FocusRequest(string? Focus);

    /// <summary>What they want to see first: "sim", "f1" or "both".</summary>
    [Authorize]
    [HttpPut("focus")]
    public async Task<ActionResult> SetFocus([FromBody] FocusRequest body)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        if (!Enum.TryParse<Focus>(body.Focus, ignoreCase: true, out var focus) || !Enum.IsDefined(focus))
            return BadRequest(new { Message = "focus must be sim, f1 or both." });

        var user = await _context.Users.FindAsync(userId);
        if (user == null) return NotFound(new { Message = "There is no such account." });
        user.Focus = focus;
        await _context.SaveChangesAsync();
        return NoContent();
    }

    [Authorize]
    [HttpPost("change-password")]
    [EnableRateLimiting(RateLimits.Profile)]
    public async Task<ActionResult> ChangePassword([FromBody] ChangePasswordDto change)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        try
        {
            // The new password ends every sign-in, this one too: the answer has the one to go on with.
            return await _userService.ChangePasswordAsync(userId, change) && await _authService.SignInAgainAsync(userId) is { } token
                ? Ok(new { Token = token })
                : NotFound(new { Message = "There is no such account." });
        }
        catch (ProfileRefusedException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
    }
}
