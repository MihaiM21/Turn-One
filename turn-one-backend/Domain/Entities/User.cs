using System.Text.Json.Serialization;
using Domain.Enums;

namespace Domain.Entities;

public class User
{
    public Guid Id { get; set; }
    public string Email { get; set; } = null!;
    public string Username { get; set; } = null!;
    // Credential material is never serialised, whichever endpoint returns the entity.
    [JsonIgnore]
    public string Password { get; set; } = null!;

    /// <summary>Goes up with every new password: what was signed in before it no longer opens the account.</summary>
    [JsonIgnore]
    public int SessionVersion { get; set; }

    public void ChangePassword(string hash)
    {
        Password = hash;
        SessionVersion++;
    }

    public string? AvatarUrl { get; set; }
    public Role Role { get; set; } = Role.USER;
    /// <summary>Null when they were never asked: accounts from before the question.</summary>
    public Focus? Focus { get; set; }
    public int Coins { get; set; } = 0;
    public int Level { get; set; } = 1;
    public int Experience { get; set; } = 0;
    public PlanType Plan { get; set; } = PlanType.BASIC;
    public DateTime PlanStartDate { get; set; } = DateTime.UtcNow;
    public DateTime? PlanEndDate { get; set; }
    public bool AutoRenew { get; set; } = false;
    
    public int Tokens { get; set; } = 30;
    public DateTime LastTokenRefillDate { get; set; } = DateTime.UtcNow;

    // Creator program: watermark-free export + 4K transparent export are
    // gated on Role == CONTENT_CREATOR (the existing role, assigned via the
    // admin "Change Role" action) — not a separate flag. This optional
    // override lets an admin grant a content creator a monthly token amount
    // other than their plan's default; it only applies when Role is
    // CONTENT_CREATOR (see SubscriptionService.GetMonthlyTokens).
    public int? CreatorTokenAllowance { get; set; }
    
    public DateTime? LastDailyGiftDate { get; set; }
    public bool HasClaimedStarterPack { get; set; } = false;
    
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastLogin { get; set; }
    
    // Email confirmation
    public bool IsEmailConfirmed { get; set; } = false;
    [JsonIgnore]
    public string? EmailConfirmationToken { get; set; }
    [JsonIgnore]
    public DateTime? EmailConfirmationTokenExpires { get; set; }
    
    // Password reset
    [JsonIgnore]
    public string? PasswordResetToken { get; set; }
    [JsonIgnore]
    public DateTime? PasswordResetTokenExpires { get; set; }
}