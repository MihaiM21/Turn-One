using System;
using System.ComponentModel.DataAnnotations;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Application.DTOs;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services
{
    /// <summary>A profile change that is not allowed; the message is for the person who asked.</summary>
    public sealed class ProfileRefusedException : Exception
    {
        public ProfileRefusedException(string message) : base(message) { }
    }

    public class UserService : IUserService
    {
        /// <summary>The same as when signing up.</summary>
        private const int ShortestPassword = 6;

        private readonly TurnOneDbContext _context;

        public UserService(TurnOneDbContext context)
        {
            _context = context;
        }

        public async Task<bool> UpdateUserProfile(string userId, UpdatedUserDto updatedUserDto)
        {
            if (string.IsNullOrEmpty(userId) || updatedUserDto == null)
            {
                Console.WriteLine("Invalid userId or updatedUserDto is null.");
                return false;
            }

            // Try parse the incoming userId (claims usually contain a Guid string)
            if (!Guid.TryParse(userId, out var requestingUserId))
            {
                Console.WriteLine("Invalid userId format.");
                return false;
            }

            // What is left empty stays as it is.
            var newUsername = (updatedUserDto.username ?? string.Empty).Trim();
            var newEmail = (updatedUserDto.email ?? string.Empty).Trim();

            var user = await _context.Users.FindAsync(requestingUserId);
            if (user == null)
            {
                Console.WriteLine("Requesting user not found.");
                return false;
            }

            if (newEmail.Length > 0 && !newEmail.Equals(user.Email, StringComparison.OrdinalIgnoreCase))
            {
                await RefuseEmailAsync(user, newEmail, updatedUserDto.currentPassword);
                user.Email = newEmail;
                // A link that was already sent went to the old address.
                user.PasswordResetToken = null;
                user.PasswordResetTokenExpires = null;
            }

            if (newUsername.Length > 0)
            {
                var normalizedUsername = newUsername.ToLower();
                if (await _context.Users.AnyAsync(u => u.Id != requestingUserId && u.Username.ToLower() == normalizedUsername))
                    throw new ProfileRefusedException("That username is taken.");
                user.Username = newUsername;
            }

            // Allow avatarUrl to be null/omitted.
            user.AvatarUrl = updatedUserDto.avatarUrl;

            await _context.SaveChangesAsync();
            return true;
        }

        public async Task<bool> ChangePasswordAsync(Guid userId, ChangePasswordDto change)
        {
            if (string.IsNullOrEmpty(change.CurrentPassword)) throw new ProfileRefusedException("Type your current password.");
            if (change.NewPassword is not { Length: >= ShortestPassword } next)
                throw new ProfileRefusedException($"The new password needs at least {ShortestPassword} characters.");
            if (next != change.ConfirmPassword) throw new ProfileRefusedException("The new passwords don't match.");

            var user = await _context.Users.FindAsync(userId);
            if (user == null) return false;
            if (!Passwords.Match(change.CurrentPassword, user.Password)) throw new ProfileRefusedException("That password isn't right.");
            if (next == change.CurrentPassword) throw new ProfileRefusedException("That is the password you already have.");

            user.ChangePassword(BCrypt.Net.BCrypt.HashPassword(next));
            user.PasswordResetToken = null;
            user.PasswordResetTokenExpires = null;
            await _context.SaveChangesAsync();
            return true;
        }

        /// <summary>
        /// Whoever has the address can reset the password, so changing it takes more than being signed in.
        /// The password is looked at before anything is said about other accounts.
        /// </summary>
        private async Task RefuseEmailAsync(User user, string newEmail, string? password)
        {
            // An admin's password opens every backup.
            if (user.Role == Role.ADMIN) throw new ProfileRefusedException("An admin's email address can't be changed here.");
            if (string.IsNullOrEmpty(password)) throw new ProfileRefusedException("Type your password to change your email address.");
            if (!Passwords.Match(password, user.Password)) throw new ProfileRefusedException("That password isn't right.");
            if (!new EmailAddressAttribute().IsValid(newEmail)) throw new ProfileRefusedException("That isn't an email address.");

            var normalizedEmail = newEmail.ToLower();
            if (await _context.Users.AnyAsync(u => u.Id != user.Id && u.Email.ToLower() == normalizedEmail))
                throw new ProfileRefusedException("That email address already has an account.");
        }
    }
}