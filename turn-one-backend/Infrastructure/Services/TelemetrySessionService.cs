using Domain.Telemetry;
using Application.DTOs;
using Application.Interfaces;
using Application.Telemetry;
using Domain.Entities;
using Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace Infrastructure.Services;

public class TelemetrySessionService : ITelemetrySessionService
{
    private readonly TurnOneDbContext _context;

    public TelemetrySessionService(TurnOneDbContext context)
    {
        _context = context;
    }

    public async Task<TelemetrySession> StartOrUpsertSessionAsync(
        Guid sessionId, Guid userId, PlanType plan,
        string car, string track, string driver,
        string sessionType, TelemetryMode mode,
        DateTime startedAt)
    {
        var existing = await _context.TelemetrySessions.FindAsync(sessionId);
        EnsureOwner(existing, userId);

        if (existing != null)
        {
            // Upsert — only overwrite fields that are populated (late-static pattern)
            if (!string.IsNullOrEmpty(car)) existing.CarModel = car;
            if (!string.IsNullOrEmpty(track)) existing.Track = track;
            if (!string.IsNullOrEmpty(driver)) existing.DriverName = driver;
            if (!string.IsNullOrEmpty(sessionType)) existing.SessionType = sessionType;
            existing.Status = TelemetrySessionStatus.Active;
            existing.IsActive = true;
            existing.EndedAt = null;
            existing.LastSeenAt = startedAt;
            await _context.SaveChangesAsync();
            return existing;
        }

        // A user's sessions are never deleted to make room for a new one (plan decision D5).
        var newSession = new TelemetrySession
        {
            Id = sessionId,
            UserId = userId,
            CarModel = car,
            Track = track,
            DriverName = driver,
            SessionType = sessionType,
            Mode = mode,
            Visibility = TelemetryVisibility.Private,
            Status = TelemetrySessionStatus.Active,
            IsActive = true,
            StartedAt = startedAt,
            LastSeenAt = startedAt
        };

        _context.TelemetrySessions.Add(newSession);

        var simUser = await _context.SimUsers.FirstOrDefaultAsync(u => u.UserId == userId);
        if (simUser == null)
        {
            simUser = new SimUser { UserId = userId, TotalSessions = 1, LastSessionAt = DateTime.UtcNow };
            _context.SimUsers.Add(simUser);
        }
        else
        {
            simUser.TotalSessions++;
            simUser.LastSessionAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();
        return newSession;
    }

    public async Task<TelemetrySession> StartOrUpsertSessionV2Async(StartSessionV2Request request)
    {
        var existing = await _context.TelemetrySessions.FindAsync(request.SessionId);
        EnsureOwner(existing, request.UserId);
        TelemetrySession session;

        if (existing != null)
        {
            ApplyV2Fields(existing, request);
            existing.Status = TelemetrySessionStatus.Active;
            existing.IsActive = true;
            existing.EndedAt = null;
            existing.LastSeenAt = request.StartedAt;
            session = existing;
        }
        else
        {
            // A user's sessions are never deleted to make room for a new one (plan decision D5).
            var newSession = new TelemetrySession
            {
                Id = request.SessionId,
                UserId = request.UserId,
                Mode = request.Mode,
                Visibility = TelemetryVisibility.Private,
                Status = TelemetrySessionStatus.Active,
                IsActive = true,
                StartedAt = request.StartedAt,
                LastSeenAt = request.StartedAt,
            };
            ApplyV2Fields(newSession, request);

            _context.TelemetrySessions.Add(newSession);

            var simUser = await _context.SimUsers.FirstOrDefaultAsync(u => u.UserId == request.UserId);
            if (simUser == null)
            {
                simUser = new SimUser { UserId = request.UserId, TotalSessions = 1, LastSessionAt = DateTime.UtcNow };
                _context.SimUsers.Add(simUser);
            }
            else
            {
                simUser.TotalSessions++;
                simUser.LastSessionAt = DateTime.UtcNow;
            }

            session = newSession;
        }

        if (SimIds.Normalize(request.TrackId) is { } trackId)
            session.TrackProfileId = (await UpsertTrackProfileAsync(request, trackId)).Id;

        await _context.SaveChangesAsync();
        return session;
    }

    // Session ids are chosen by the client, so a known id must never be taken over by another user.
    private static void EnsureOwner(TelemetrySession? existing, Guid userId)
    {
        if (existing != null && existing.UserId != userId)
            throw new UnauthorizedAccessException($"Session {existing.Id} belongs to another user.");
    }

    private static void ApplyV2Fields(TelemetrySession session, StartSessionV2Request request)
    {
        session.Source = request.Source;
        session.TrackId = request.TrackId;
        session.TrackLengthM = request.TrackLengthM;
        session.SectorCount = request.SectorCount;
        session.SessionKind = request.SessionKind;
        session.SchemaVersion = 2;
        session.TickRateHz = request.TickRateHz;
        session.CarId = request.CarId;
        if (!string.IsNullOrEmpty(request.CarName)) session.CarModel = request.CarName;
        if (!string.IsNullOrEmpty(request.CarClass)) session.CarClass = request.CarClass.Length > 64 ? request.CarClass[..64] : request.CarClass;
        if (!string.IsNullOrEmpty(request.TrackName)) session.Track = request.TrackName;
        session.SessionType = request.SessionTypeRaw ?? WireEnums.SessionTypeName(request.SessionKind);
        if (!string.IsNullOrEmpty(request.Driver)) session.DriverName = request.Driver;
    }

    private async Task<TrackProfile> UpsertTrackProfileAsync(StartSessionV2Request request, string trackId)
    {
        var profile = await _context.TrackProfiles
            .FirstOrDefaultAsync(p => p.Source == request.Source && p.TrackId == trackId);

        if (profile == null)
        {
            profile = new TrackProfile
            {
                Id = Guid.NewGuid(),
                Source = request.Source,
                TrackId = trackId,
                DisplayName = request.TrackName ?? request.TrackId!,
                LengthM = request.TrackLengthM ?? 0f,
                SectorCount = (short)(request.SectorCount ?? 3),
                SectorBoundariesM = request.SectorBoundariesM ?? Array.Empty<float>(),
                Status = TrackProfileStatus.Provisional,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            _context.TrackProfiles.Add(profile);
        }
        else
        {
            var changed = false;
            if (profile.LengthM <= 0 && request.TrackLengthM is > 0)
            {
                profile.LengthM = request.TrackLengthM.Value;
                changed = true;
            }
            if (changed) profile.UpdatedAt = DateTime.UtcNow;
        }

        return profile;
    }

    public async Task<Guid?> GetSessionOwnerAsync(Guid sessionId)
    {
        return await _context.TelemetrySessions
            .Where(s => s.Id == sessionId)
            .Select(s => (Guid?)s.UserId)
            .FirstOrDefaultAsync();
    }

    public async Task EndSessionAsync(Guid sessionId, DateTime endedAt, int completedLaps, int bestLapMs)
    {
        var session = await _context.TelemetrySessions.FindAsync(sessionId);
        if (session != null)
        {
            // ACC opens a session for a moment while it is still loading, before it knows the track or the car.
            if (completedLaps <= 0 && string.IsNullOrWhiteSpace(session.Track) && string.IsNullOrWhiteSpace(session.TrackId)
                && !await _context.TelemetryLaps.AnyAsync(l => l.SessionId == sessionId))
            {
                _context.TelemetrySessions.Remove(session);
                await _context.SaveChangesAsync();
                return;
            }

            session.Status = TelemetrySessionStatus.Ended;
            session.IsActive = false;
            session.EndedAt = endedAt;
            if (completedLaps > 0) session.LapCount = completedLaps;
            // The server keeps its own best from the lap records; the client's figure only fills a gap,
            // and only when it is a believable lap (BUG-019).
            if (!LapPlausibility.IsPlausible(session.BestLapMs, session.TrackLengthM)
                && LapPlausibility.IsPlausible(bestLapMs, session.TrackLengthM))
                session.BestLapMs = bestLapMs;
            await _context.SaveChangesAsync();
        }
    }

    public async Task SetSessionStatusAsync(Guid sessionId, TelemetrySessionStatus status)
    {
        var session = await _context.TelemetrySessions.FindAsync(sessionId);
        if (session != null)
        {
            session.Status = status;
            session.IsActive = status != TelemetrySessionStatus.Ended;
            await _context.SaveChangesAsync();
        }
    }

    public async Task TouchHeartbeatAsync(Guid sessionId, string? clientVersion, DateTime at)
    {
        var session = await _context.TelemetrySessions.FindAsync(sessionId);
        if (session != null)
        {
            session.LastSeenAt = at;
            if (!string.IsNullOrEmpty(clientVersion)) session.ClientVersion = clientVersion;
            await _context.SaveChangesAsync();
        }
    }

    public async Task<List<TelemetrySession>> GetSessionsLastSeenBeforeAsync(DateTime cutoff)
    {
        return await _context.TelemetrySessions
            .Where(s => s.Status != TelemetrySessionStatus.Ended
                     && s.LastSeenAt != null
                     && s.LastSeenAt < cutoff)
            .ToListAsync();
    }

    public async Task<TelemetrySession?> GetActiveSessionAsync(Guid userId)
    {
        return await _context.TelemetrySessions
            .Where(s => s.UserId == userId && s.IsActive)
            .OrderByDescending(s => s.StartedAt)
            .FirstOrDefaultAsync();
    }

    public async Task<List<TelemetrySessionDto>> GetUserSessionsAsync(Guid userId)
    {
        var sessions = await _context.TelemetrySessions
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.StartedAt)
            .Include(s => s.User)
            .ToListAsync();
        return sessions.Select(MapToDto).ToList();
    }

    public async Task<List<TelemetrySessionDto>> GetPublicLiveSessionsAsync()
    {
        var sessions = await _context.TelemetrySessions
            .Where(s => s.Visibility == TelemetryVisibility.Public && s.IsActive)
            .OrderByDescending(s => s.StartedAt)
            .Include(s => s.User)
            .ToListAsync();
        return sessions.Select(MapToDto).ToList();
    }

    public async Task<List<TelemetrySessionDto>> GetPublicSessionsAsync()
    {
        var sessions = await _context.TelemetrySessions
            .Where(s => s.Visibility == TelemetryVisibility.Public)
            .OrderByDescending(s => s.StartedAt)
            .Include(s => s.User)
            .ToListAsync();
        return sessions.Select(MapToDto).ToList();
    }

    public async Task<TelemetrySessionDto?> GetSessionDetailAsync(Guid sessionId, Guid requestingUserId)
    {
        var session = await _context.TelemetrySessions
            .Include(s => s.User)
            .FirstOrDefaultAsync(s => s.Id == sessionId);

        if (session == null) return null;
        if (session.UserId != requestingUserId && session.Visibility == TelemetryVisibility.Private) return null;

        return new TelemetrySessionDto
        {
            Id = session.Id,
            UserId = session.UserId,
            Username = session.User.Username,
            CarModel = session.CarModel,
            Track = session.Track,
            DriverName = session.DriverName,
            SessionType = session.SessionType,
            Mode = session.Mode,
            Visibility = session.Visibility,
            Status = session.Status,
            IsActive = session.IsActive,
            LapCount = session.LapCount,
            BestLapMs = session.BestLapMs,
            ClientVersion = session.ClientVersion,
            StartedAt = session.StartedAt,
            EndedAt = session.EndedAt,
            LastSeenAt = session.LastSeenAt
        };
    }

    public async Task UpdateVisibilityAsync(Guid sessionId, Guid userId, TelemetryVisibility visibility)
    {
        var session = await _context.TelemetrySessions.FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId);
        if (session != null)
        {
            session.Visibility = visibility;
            await _context.SaveChangesAsync();
        }
    }

    public async Task DeleteSessionAsync(Guid sessionId, Guid userId)
    {
        var session = await _context.TelemetrySessions.FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId);
        if (session != null)
        {
            _context.TelemetrySessions.Remove(session);
            await _context.SaveChangesAsync();
        }
    }

    public async Task RecordLapAsync(TelemetryLap lap)
    {
        _context.TelemetryLaps.Add(lap);

        var session = await _context.TelemetrySessions.FindAsync(lap.SessionId);
        if (session != null)
        {
            session.LapCount = Math.Max(session.LapCount, lap.LapNumber);
            session.BestLapMs = LapPlausibility.NextSessionBest(session.BestLapMs, lap.LapTimeMs, lap.IsValid, session.TrackLengthM);
        }

        await _context.SaveChangesAsync();
    }

    public async Task<List<DriverTotalsDto>> GetDriverTotalsAsync(int limit = 50)
    {
        var drivers = await _context.SimUsers.AsNoTracking()
            .Include(u => u.User)
            .Where(u => u.LeaderboardVisibility != LeaderboardVisibility.Hidden)
            .OrderByDescending(u => u.TotalDistanceKm)
            .Take(limit)
            .ToListAsync();
        return drivers.Select(u => new DriverTotalsDto
        {
            Id = u.Id,
            Username = u.LeaderboardVisibility == LeaderboardVisibility.Public ? u.User.Username : SimLeaderboardService.AnonymousName(u.UserId),
            TotalDistanceKm = u.TotalDistanceKm,
            TotalLaps = u.TotalLaps,
            TotalSessions = u.TotalSessions,
            HighestSpeedKmh = u.HighestSpeedKmh,
            TotalPlayTimeSeconds = u.TotalPlayTimeSeconds,
            LastSessionAt = u.LastSessionAt,
        }).ToList();
    }

    public async Task UpdateSimUserStatsAsync(Guid userId, double distanceKm, int playTimeSeconds, float highestSpeedKmh)
    {
        var simUser = await _context.SimUsers.FirstOrDefaultAsync(u => u.UserId == userId);
        if (simUser != null)
        {
            simUser.TotalDistanceKm += distanceKm;
            simUser.TotalPlayTimeSeconds += playTimeSeconds;
            if (highestSpeedKmh > simUser.HighestSpeedKmh) simUser.HighestSpeedKmh = highestSpeedKmh;
            simUser.TotalLaps++;
            await _context.SaveChangesAsync();
        }
    }

    private static TelemetrySessionDto MapToDto(TelemetrySession s) => new()
    {
        Id = s.Id,
        UserId = s.UserId,
        Username = s.User?.Username ?? "",
        Source = s.Source.ToString(),
        TrackId = s.TrackId,
        TrackProfileId = s.TrackProfileId,
        TrackLengthM = s.TrackLengthM,
        SessionKind = s.SessionKind.ToString(),
        SchemaVersion = s.SchemaVersion,
        CarId = s.CarId,
        CarModel = s.CarModel,
        Track = s.Track,
        DriverName = s.DriverName,
        SessionType = s.SessionType,
        Mode = s.Mode,
        Visibility = s.Visibility,
        Status = s.Status,
        IsActive = s.IsActive,
        LapCount = s.LapCount,
        BestLapMs = s.BestLapMs,
        ClientVersion = s.ClientVersion,
        StartedAt = s.StartedAt,
        EndedAt = s.EndedAt,
        LastSeenAt = s.LastSeenAt
    };
}
