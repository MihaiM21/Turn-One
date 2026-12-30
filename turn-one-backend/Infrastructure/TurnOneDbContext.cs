using Domain.Entities;
using Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure;

public class TurnOneDbContext : DbContext
{
    public TurnOneDbContext(DbContextOptions<TurnOneDbContext> options) : base(options)
    {
    }
    
    public DbSet<User> Users { get; set; } = null!;
    public DbSet<Prediction> Predictions { get; set; } = null!;
    public DbSet<Trivia> Trivias { get; set; } = null!;
    public DbSet<TriviaAttempt> TriviaAttempts { get; set; } = null!;
    public DbSet<Leaderboard> Leaderboards { get; set; } = null!;
    public DbSet<CoinTransaction> CoinTransactions { get; set; } = null!;
    public DbSet<ApiWishlist> ApiWishlists { get; set; } = null!;

    public DbSet<Media> Media { get; set; } = null!;
    public DbSet<Notification> Notifications { get; set; } = null!;
    public DbSet<UserNotification> UserNotifications { get; set; } = null!;
    
    // Simracing telemetry entities
    public DbSet<SimUser> SimUsers { get; set; } = null!;
    public DbSet<TelemetrySession> TelemetrySessions { get; set; } = null!;
    public DbSet<TelemetryLap> TelemetryLaps { get; set; } = null!;
    public DbSet<LapTelemetry> LapTelemetries { get; set; } = null!;
    public DbSet<LapCorner> LapCorners { get; set; } = null!;
    public DbSet<TrackProfile> TrackProfiles { get; set; } = null!;
    public DbSet<OverlayShareToken> OverlayShareTokens { get; set; } = null!;

    // Turn One Link device pairing (HCR-006)
    public DbSet<Device> Devices { get; set; } = null!;
    public DbSet<DevicePairing> DevicePairings { get; set; } = null!;
    public DbSet<DeviceRefreshToken> DeviceRefreshTokens { get; set; } = null!;

    // Lap uploads from Turn One Link (HCR-007)
    public DbSet<LapUpload> LapUploads { get; set; } = null!;

    // Track / car catalog (HCR-008) and lap-time leaderboards (HCR-009)
    public DbSet<TrackLayout> TrackLayouts { get; set; } = null!;
    public DbSet<TrackAlias> TrackAliases { get; set; } = null!;
    public DbSet<CarClass> CarClasses { get; set; } = null!;
    public DbSet<Car> Cars { get; set; } = null!;
    public DbSet<CarAlias> CarAliases { get; set; } = null!;
    public DbSet<LapValidation> LapValidations { get; set; } = null!;

    // AI dataset consent (HCR-015)
    public DbSet<AiConsent> AiConsents { get; set; } = null!;

    // Sim-racing closed beta applications
    public DbSet<BetaApplication> BetaApplications { get; set; } = null!;

    // Telemetry token-usage / request log
    public DbSet<TelemetryGenerationRequest> TelemetryGenerationRequests { get; set; } = null!;
    public DbSet<TelemetryLogSettings> TelemetryLogSettings { get; set; } = null!;

    // Page maintenance
    public DbSet<PageStatus> PageStatuses { get; set; } = null!;

    // Admin: chart export presets
    public DbSet<ExportPreset> ExportPresets { get; set; } = null!;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Email).IsRequired();
            entity.Property(e => e.Username).IsRequired();
            entity.Property(e => e.Password).IsRequired();
            entity.Property(e => e.AvatarUrl).IsRequired(false);

            entity.Property(e => e.Plan).IsRequired().HasDefaultValue(PlanType.BASIC);
            entity.Property(e => e.Role).IsRequired().HasDefaultValue(Role.USER);
            entity.Property(e => e.PlanStartDate).IsRequired();
            entity.Property(e => e.PlanEndDate).IsRequired(false);
            entity.Property(e => e.AutoRenew).IsRequired().HasDefaultValue(false);

            entity.Property(e => e.Tokens).IsRequired().HasDefaultValue(30);
            entity.Property(e => e.LastTokenRefillDate).IsRequired();

            entity.Property(e => e.CreatorTokenAllowance).IsRequired(false);

            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.LastLogin).IsRequired(false);

            entity.HasIndex(e => e.Email).IsUnique();
            entity.HasIndex(e => e.Username).IsUnique();
            
            // Email confirmation
            entity.Property(e => e.IsEmailConfirmed).IsRequired().HasDefaultValue(false);
            entity.Property(e => e.EmailConfirmationToken).IsRequired(false);
            entity.Property(e => e.EmailConfirmationTokenExpires).IsRequired(false);
            
            // Password reset
            entity.Property(e => e.PasswordResetToken).IsRequired(false);
            entity.Property(e => e.PasswordResetTokenExpires).IsRequired(false);
        });

        modelBuilder.Entity<Prediction>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId);
            entity.Property(e => e.Status).IsRequired();
            entity.HasIndex(e => e.UserId);
            entity.HasIndex(e => e.Status);
        });

        modelBuilder.Entity<Trivia>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Question).IsRequired();
            entity.Property(e => e.CorrectAnswer).IsRequired();
        });

        modelBuilder.Entity<TriviaAttempt>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId);
            entity.HasOne(e => e.Trivia).WithMany(t => t.Attempts).HasForeignKey(e => e.TriviaId);
            entity.HasIndex(e => e.UserId);
            entity.HasIndex(e => e.TriviaId);
        });

        modelBuilder.Entity<Leaderboard>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId);
            entity.HasIndex(e => e.UserId);
            entity.HasIndex(e => e.Season);
            entity.HasIndex(e => e.GlobalRank);
        });

        modelBuilder.Entity<CoinTransaction>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId);
            entity.Property(e => e.Type).IsRequired();
            entity.HasIndex(e => e.UserId);
            entity.HasIndex(e => e.CreatedAt);
        });

        modelBuilder.Entity<ApiWishlist>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Email).IsRequired();
            entity.Property(e => e.SubscribedAt).IsRequired();
            entity.Property(e => e.IsNotified).IsRequired().HasDefaultValue(false);
            entity.Property(e => e.IpAddress).IsRequired(false);
            entity.HasIndex(e => e.Email).IsUnique();
            entity.HasIndex(e => e.SubscribedAt);
        });

        modelBuilder.Entity<Media>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.FileName).IsRequired();
            entity.Property(e => e.OriginalFileName).IsRequired();
            entity.Property(e => e.AltText).IsRequired().HasDefaultValue("");
            entity.Property(e => e.FilePath).IsRequired();
            entity.Property(e => e.FileType).IsRequired();
            entity.Property(e => e.FileSize).IsRequired();
            entity.Property(e => e.UploadedAt).IsRequired();
            entity.HasIndex(e => e.FileName);
            entity.HasIndex(e => e.UploadedAt);
        });

        modelBuilder.Entity<SimUser>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithOne().HasForeignKey<SimUser>(e => e.UserId);
            entity.HasIndex(e => e.UserId).IsUnique();
        });

        modelBuilder.Entity<TelemetrySession>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId);
            entity.HasMany(e => e.Laps).WithOne(l => l.Session).HasForeignKey(l => l.SessionId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(e => e.TrackProfile).WithMany().HasForeignKey(e => e.TrackProfileId).OnDelete(DeleteBehavior.SetNull);
            entity.Property(e => e.Source).HasDefaultValue(SimSource.Acc);
            entity.Property(e => e.SessionKind).HasDefaultValue(NormalizedSessionType.Other);
            entity.Property(e => e.SchemaVersion).HasDefaultValue(1);
            entity.HasIndex(e => e.UserId);
            entity.HasIndex(e => e.StartedAt);
            // "My laps on this track" across sessions.
            entity.HasIndex(e => new { e.UserId, e.TrackProfileId, e.StartedAt });
        });

        modelBuilder.Entity<TelemetryLap>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => new { e.SessionId, e.LapNumber }).IsUnique();
            entity.HasIndex(e => new { e.SessionId, e.IsValid, e.LapTimeMs });
            entity.Property(e => e.Kind).HasDefaultValue(LapKind.Flying);
            entity.Property(e => e.ProcessingStatus).HasDefaultValue(LapProcessingStatus.Legacy);
            entity.HasOne(e => e.Telemetry).WithOne(t => t.Lap).HasForeignKey<LapTelemetry>(t => t.TelemetryLapId).OnDelete(DeleteBehavior.Cascade);
            entity.HasMany(e => e.Corners).WithOne(c => c.Lap).HasForeignKey(c => c.TelemetryLapId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<LapTelemetry>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => e.TelemetryLapId).IsUnique();
            entity.HasIndex(e => e.SessionId);
        });

        modelBuilder.Entity<LapCorner>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => new { e.TelemetryLapId, e.CornerIndex }).IsUnique();
            entity.HasIndex(e => new { e.TrackProfileId, e.RefCornerIndex });
        });

        modelBuilder.Entity<TrackProfile>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => new { e.Source, e.TrackId }).IsUnique();
        });

        modelBuilder.Entity<OverlayShareToken>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.Token).IsUnique();
            entity.HasIndex(e => e.UserId);
        });

        modelBuilder.Entity<Device>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.UserId);
        });

        modelBuilder.Entity<DevicePairing>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => e.DeviceCodeHash).IsUnique();
            entity.HasIndex(e => e.UserCode);
            entity.HasIndex(e => e.ExpiresAt);
        });

        modelBuilder.Entity<DeviceRefreshToken>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.Device).WithMany().HasForeignKey(e => e.DeviceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.TokenHash).IsUnique();
            entity.HasIndex(e => e.DeviceId);
            // A token can be ended only once, so two renewals at the same moment can't both succeed.
            entity.Property(e => e.RevokedAt).IsConcurrencyToken();
        });

        modelBuilder.Entity<TrackLayout>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => e.Slug).IsUnique();
        });
        modelBuilder.Entity<TrackAlias>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.TrackLayout).WithMany().HasForeignKey(e => e.TrackLayoutId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => new { e.Source, e.SimTrackId }).IsUnique();
        });
        modelBuilder.Entity<CarClass>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => e.Slug).IsUnique();
        });
        modelBuilder.Entity<Car>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => e.Slug).IsUnique();
            entity.HasOne(e => e.CarClass).WithMany().HasForeignKey(e => e.CarClassId).OnDelete(DeleteBehavior.SetNull);
        });
        modelBuilder.Entity<CarAlias>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.Car).WithMany().HasForeignKey(e => e.CarId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => new { e.Source, e.SimCarId }).IsUnique();
        });
        modelBuilder.Entity<AiConsent>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => e.UserId).IsUnique();
        });
        modelBuilder.Entity<BetaApplication>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithOne().HasForeignKey<BetaApplication>(e => e.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.UserId).IsUnique();
            entity.Property(e => e.Sims).IsRequired();
            entity.Property(e => e.Note).HasMaxLength(BetaApplication.NoteMaxLength).IsRequired(false);
            entity.HasIndex(e => new { e.Status, e.CreatedAt });
        });
        modelBuilder.Entity<LapValidation>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.Lap).WithMany().HasForeignKey(e => e.LapId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.LapId).IsUnique();
            entity.HasIndex(e => new { e.Source, e.TrackLayoutId, e.CarId, e.Eligible, e.LapTimeMs });
            entity.HasIndex(e => new { e.Source, e.TrackLayoutId, e.CarClassId, e.Eligible, e.LapTimeMs });
            entity.HasIndex(e => e.UserId);
        });

        modelBuilder.Entity<LapUpload>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasIndex(e => new { e.UserId, e.IdempotencyKey }).IsUnique();
            entity.HasIndex(e => new { e.SessionId, e.LapNumber });
        });

        modelBuilder.Entity<TelemetryGenerationRequest>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.SetNull);
            entity.Property(e => e.PlotType).IsRequired();
            entity.Property(e => e.EventName).IsRequired();
            entity.Property(e => e.Session).IsRequired();
            entity.Property(e => e.Drivers).IsRequired(false);
            entity.Property(e => e.ErrorMessage).IsRequired(false);
            entity.HasIndex(e => e.UserId);
            entity.HasIndex(e => e.CreatedAt);
        });

        modelBuilder.Entity<TelemetryLogSettings>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.RetentionDays).IsRequired().HasDefaultValue(90);
            entity.Property(e => e.AutoDeleteEnabled).IsRequired().HasDefaultValue(true);
            entity.Property(e => e.UpdatedAt).IsRequired();
        });

        modelBuilder.Entity<PageStatus>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.PageSlug).IsRequired();
            entity.Property(e => e.IsDisabled).IsRequired().HasDefaultValue(false);
            entity.Property(e => e.MaintenanceMessage).IsRequired(false);
            entity.Property(e => e.UpdatedAt).IsRequired();
            entity.Property(e => e.UpdatedByUsername).IsRequired(false);
            entity.HasIndex(e => e.PageSlug).IsUnique();
        });

        modelBuilder.Entity<ExportPreset>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).IsRequired();
            entity.Property(e => e.SessionType).IsRequired();
            entity.Property(e => e.ChartKeys).IsRequired();
            entity.Property(e => e.OutputSizes).IsRequired();
            entity.Property(e => e.CreatedAt).IsRequired();
            entity.Property(e => e.UpdatedAt).IsRequired();
            entity.HasOne(e => e.CreatedBy).WithMany().HasForeignKey(e => e.CreatedByUserId);
            entity.HasIndex(e => e.SessionType);
            entity.HasIndex(e => e.UpdatedAt);
        });

    }
}