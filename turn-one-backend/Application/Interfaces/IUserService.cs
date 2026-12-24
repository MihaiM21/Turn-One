using Application.DTOs;

namespace Application.Interfaces
{
    public interface IUserService
    {
        Task<bool> UpdateUserProfile(string userId, UpdatedUserDto updatedUserDto);

        /// <summary>False when there is no such account.</summary>
        Task<bool> ChangePasswordAsync(Guid userId, ChangePasswordDto change);
    }
}