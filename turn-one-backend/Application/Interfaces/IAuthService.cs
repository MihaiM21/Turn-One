
using Application.DTOs;

namespace Application.Interfaces
{
    public interface IAuthService
    {
        Task<AuthResponseDto> Login(LoginDto loginDto);
        
        Task<AuthResponseDto> Register(RegisterDto registerDto);
        
        Task<bool> ConfirmEmailAsync(string token);
        
        Task<bool> RequestPasswordResetAsync(string email);
        
        Task<bool> ResetPasswordAsync(string token, string newPassword);

        /// <summary>A new token for who has just changed their password: the one they did it with is out of date.</summary>
        Task<string?> SignInAgainAsync(Guid userId);
        
        // JWT token-based authentication doesn't typically require a server-side logout
        // Client simply discards the token
    }
}