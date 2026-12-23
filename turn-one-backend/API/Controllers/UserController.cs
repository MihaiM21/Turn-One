using System.Security.Claims;
using API.Security;
using Application.DTOs;
using Application.Interfaces;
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
    private readonly TurnOneDbContext _context;

    public UserController(IUserService userService, TurnOneDbContext context)
    {
        _userService = userService;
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

    [Authorize]
    [HttpPost("change-password")]
    [EnableRateLimiting(RateLimits.Profile)]
    public async Task<ActionResult> ChangePassword([FromBody] ChangePasswordDto change)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        try
        {
            return await _userService.ChangePasswordAsync(userId, change) ? NoContent() : NotFound(new { Message = "There is no such account." });
        }
        catch (ProfileRefusedException ex)
        {
            return BadRequest(new { Message = ex.Message });
        }
    }
}
