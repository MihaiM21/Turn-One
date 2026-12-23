using Application.DTOs;
using Domain.Enums;
using Domain.Telemetry;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Services.Laps;

public sealed record LapListQuery(string? Problem, SimSource? Sim, string? Search, LapProcessingStatus? Status, Guid? SessionId, string Sort, int Page, int PageSize);

public enum LapChangeOutcome { Ok, NotFound, Invalid, NeverEdited }

public sealed record LapChangeResult(LapChangeOutcome Outcome, AdminLapDto? Lap = null, string? Message = null);

/// <summary>Every driver's laps for the admin panel: reading, checking and changing them by hand.</summary>
public class AdminLapService
{
    public const int MaxLapMs = 3_600_000;
    public const int MaxUploadsListed = 100;
    public const string DeletedUploadStatus = "deleted";

    private readonly TurnOneDbContext _db;
    private readonly SimLeaderboardService _boards;
    private readonly SessionAggregates _aggregates;
    private readonly ILogger<AdminLapService> _logger;

    public AdminLapService(TurnOneDbContext db, SimLeaderboardService boards, SessionAggregates aggregates, ILogger<AdminLapService> logger)
    {
        _db = db;
        _boards = boards;
        _aggregates = aggregates;
        _logger = logger;
    }

    public IQueryable<LapRow> Rows() =>
        from l in _db.TelemetryLaps.AsNoTracking()
        join s in _db.TelemetrySessions on l.SessionId equals s.Id
        join u in _db.Users on s.UserId equals u.Id
        join validation in _db.LapValidations on l.Id equals validation.LapId into validations
        from v in validations.DefaultIfEmpty()
        join trackLayout in _db.TrackLayouts on v.TrackLayoutId equals (Guid?)trackLayout.Id into layouts
        from layout in layouts.DefaultIfEmpty()
        // Joins, not EXISTS: counting over every lap would otherwise probe both tables once per check.
        join telemetry in _db.LapTelemetries on l.Id equals telemetry.TelemetryLapId into telemetries
        from processed in telemetries.DefaultIfEmpty()
        // CornerDetector numbers corners from 0, so a lap with corners has this one, and only once.
        join corner in _db.LapCorners.Where(c => c.CornerIndex == 0) on l.Id equals corner.TelemetryLapId into firstCorners
        from firstCorner in firstCorners.DefaultIfEmpty()
        select new LapRow
        {
            Id = l.Id,
            SessionId = l.SessionId,
            UserId = s.UserId,
            Username = u.Username,
            Source = s.Source,
            Track = s.Track,
            Car = s.CarModel,
            LapNumber = l.LapNumber,
            LapTimeMs = l.LapTimeMs,
            Sector1Ms = l.Sector1Ms,
            Sector2Ms = l.Sector2Ms,
            Sector3Ms = l.Sector3Ms,
            IsValid = l.IsValid,
            Kind = l.Kind,
            Status = l.ProcessingStatus,
            Error = l.ProcessingError,
            ProcessorVersion = l.ProcessorVersion,
            MaxSpeedKmh = l.MaxSpeedKmh,
            DistanceM = l.LapDistanceM,
            TrackLengthM = (layout == null ? null : layout.LengthM) ?? s.TrackLengthM,
            SessionLengthM = s.TrackLengthM,
            RecordedAt = l.LapStartedAt ?? l.RecordedAt,
            CreatedAt = l.RecordedAt,
            SessionBestMs = s.BestLapMs,
            HasTelemetry = processed != null,
            HasCorners = firstCorner != null,
            CornerCount = _db.LapCorners.Count(c => c.TelemetryLapId == l.Id),
            TimeSetByValidLap = _db.TelemetryLaps.Any(o => o.SessionId == l.SessionId && o.IsValid && o.Kind == LapKind.Flying && o.LapTimeMs == l.LapTimeMs),
            HasBoard = v != null,
            BoardVersion = v == null ? null : (int?)v.ValidatorVersion,
            BoardLapTimeMs = v == null ? null : v.LapTimeMs,
            BoardEligible = v != null && v.Eligible,
            BoardReasons = v == null ? null : v.Reasons,
            NoRawDataAt = l.NoRawDataAt,
            EditedAt = l.EditedAt,
            EditedBy = _db.Users.Where(a => a.Id == l.EditedByUserId).Select(a => a.Username).FirstOrDefault(),
        };

    public async Task<AdminLapPageDto> ListAsync(LapListQuery query, CancellationToken ct = default)
    {
        var rows = Rows();
        if (query.Problem != null) rows = WithProblem(rows, query.Problem);
        if (query.Sim is { } sim) rows = rows.Where(r => r.Source == sim);
        if (query.Status is { } status) rows = rows.Where(r => r.Status == status);
        if (query.SessionId is { } sessionId) rows = rows.Where(r => r.SessionId == sessionId);
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            // Contains keeps % and _ as ordinary characters, on every provider.
            var term = query.Search.Trim().ToLower();
            rows = rows.Where(r => r.Username.ToLower().Contains(term) || r.Track.ToLower().Contains(term) || r.Car.ToLower().Contains(term));
        }

        var total = await rows.CountAsync(ct);

        var sorted = query.Sort switch
        {
            "oldest" => rows.OrderBy(r => r.RecordedAt).ThenBy(r => r.Id),
            "fastest" => rows.OrderBy(r => r.LapTimeMs == null).ThenBy(r => r.LapTimeMs).ThenBy(r => r.Id),
            _ => rows.OrderByDescending(r => r.RecordedAt).ThenByDescending(r => r.Id),
        };
        var ids = await sorted.Skip((query.Page - 1) * query.PageSize).Take(query.PageSize).Select(r => r.Id).ToListAsync(ct);

        return new AdminLapPageDto(await LoadAsync(ids, ct), total, query.Page, query.PageSize);
    }

    /// <summary>The laps in the order of <paramref name="ids"/>; ids that no longer exist are left out.</summary>
    public async Task<List<AdminLapDto>> LoadAsync(IReadOnlyList<Guid> ids, CancellationToken ct = default)
    {
        if (ids.Count == 0) return new();
        var wanted = ids.ToList();
        var rows = await Rows().Where(r => wanted.Contains(r.Id)).ToListAsync(ct);
        var checks = LapProblems.Define(DateTime.UtcNow).Select(p => (p.Key, Is: p.Is.Compile())).ToList();
        var byId = rows.ToDictionary(r => r.Id);
        return ids.Where(byId.ContainsKey)
            .Select(id => ToDto(byId[id], checks.Where(c => c.Is(byId[id])).Select(c => c.Key).ToList()))
            .ToList();
    }

    public async Task<AdminLapDto?> GetAsync(Guid id, CancellationToken ct = default) =>
        (await LoadAsync(new[] { id }, ct)).FirstOrDefault();

    /// <summary>Ids of laps with a problem ("any" for all of them), newest first.</summary>
    public Task<List<Guid>> IdsWithProblemAsync(string problem, int max, CancellationToken ct = default) =>
        WithProblem(Rows(), problem).OrderByDescending(r => r.RecordedAt).ThenByDescending(r => r.Id)
            .Select(r => r.Id).Take(max).ToListAsync(ct);

    public async Task<AdminLapSummaryDto> SummaryAsync(CancellationToken ct = default)
    {
        var problems = LapProblems.Define(DateTime.UtcNow);
        var counts = await LapProblems.CountAsync(Rows(), problems, ct);
        var lost = await LostUploads().CountAsync(ct);
        return new AdminLapSummaryDto(counts.Total, counts.Any,
            LapProblems.Keys.Select(k => new LapProblemCountDto(k, counts.Of(k))).ToList(), lost, new RawDataStateDto(true, null));
    }

    public async Task<LostUploadListDto> LostUploadsAsync(CancellationToken ct = default)
    {
        var total = await LostUploads().CountAsync(ct);
        var items = await LostUploads()
            .OrderByDescending(u => u.ReceivedAt)
            .Take(MaxUploadsListed)
            .Select(u => new
            {
                Upload = u,
                Username = _db.Users.Where(x => x.Id == u.UserId).Select(x => x.Username).FirstOrDefault(),
            })
            .ToListAsync(ct);
        return new LostUploadListDto(items.Select(i => new LostUploadDto(
            i.Upload.Id,
            i.Username == null ? null : new AdminLapDriverDto(i.Upload.UserId, i.Username),
            i.Upload.SessionId, i.Upload.LapNumber, i.Upload.Status, i.Upload.Error,
            i.Upload.SizeBytes, i.Upload.TickCount, i.Upload.ReceivedAt)).ToList(), total);
    }

    public async Task<LapChangeResult> EditAsync(Guid adminId, Guid lapId, AdminLapEditRequest request, CancellationToken ct = default)
    {
        static bool InRange(int? ms) => ms is null or (>= 1 and <= MaxLapMs);
        LapChangeResult Invalid(string message) => new(LapChangeOutcome.Invalid, Message: message);

        if (!InRange(request.LapTimeMs)) return Invalid("The lap time has to be between 1 ms and one hour.");
        if (request.SectorsMs is not { Length: 3 }) return Invalid("Give exactly three sector times; leave the unknown ones empty.");
        if (!request.SectorsMs.All(InRange)) return Invalid("Each sector time has to be between 1 ms and one hour.");
        if (request.IsValid is not { } isValid) return Invalid("Say whether the lap is valid.");
        if (!Enum.TryParse<LapKind>(request.Kind, true, out var kind) || int.TryParse(request.Kind, out _) || !Enum.IsDefined(kind))
            return Invalid("That is not a kind of lap.");

        var lap = await _db.TelemetryLaps.Include(l => l.Session).FirstOrDefaultAsync(l => l.Id == lapId, ct);
        if (lap == null) return new(LapChangeOutcome.NotFound);

        if (isValid && kind != LapKind.Flying) return Invalid("Only a flying lap can be valid.");
        if (isValid && !LapPlausibility.IsPlausible(request.LapTimeMs, lap.Session.TrackLengthM))
            return Invalid("That time is too quick to be a real lap on this track, so the lap can't be valid.");

        var before = LapValues.Of(lap);
        var after = new LapValues(request.LapTimeMs, request.SectorsMs, isValid, kind);
        lap.BeforeEdit ??= before.ToJson();
        after.ApplyTo(lap);
        lap.EditedAt = DateTime.UtcNow;
        lap.EditedByUserId = adminId;
        await _db.SaveChangesAsync(ct);

        LogChange(adminId, "edited", lapId, before, after);
        return await RecheckAsync(lapId, lap.SessionId, before.LapTimeMs, after.LapTimeMs, ct);
    }

    public async Task<LapChangeResult> UndoEditAsync(Guid adminId, Guid lapId, CancellationToken ct = default)
    {
        var lap = await _db.TelemetryLaps.FirstOrDefaultAsync(l => l.Id == lapId, ct);
        if (lap == null) return new(LapChangeOutcome.NotFound);
        if (lap.BeforeEdit == null) return new(LapChangeOutcome.NeverEdited, Message: "This lap was never changed by hand.");

        var before = LapValues.Of(lap);
        var original = LapValues.FromJson(lap.BeforeEdit);
        original.ApplyTo(lap);
        lap.BeforeEdit = null;
        lap.EditedAt = null;
        lap.EditedByUserId = null;
        await _db.SaveChangesAsync(ct);

        LogChange(adminId, "undid the edit of", lapId, before, original);
        return await RecheckAsync(lapId, lap.SessionId, before.LapTimeMs, original.LapTimeMs, ct);
    }

    public async Task<LapChangeResult> SetExcludedAsync(Guid adminId, Guid lapId, bool excluded, CancellationToken ct = default)
    {
        if (!await _db.TelemetryLaps.AnyAsync(l => l.Id == lapId, ct)) return new(LapChangeOutcome.NotFound);

        if (!excluded) await _boards.IncludeAsync(lapId);
        else if (!await _boards.ExcludeAsync(lapId))
        {
            // Never checked yet: the check makes the row the exclusion is written on.
            await _boards.OnLapProcessedAsync(lapId);
            await _boards.ExcludeAsync(lapId);
        }

        _logger.LogInformation("Admin {AdminId} set lap {LapId} excluded from leaderboards: {Excluded}", adminId, lapId, excluded);
        return new(LapChangeOutcome.Ok, await GetAsync(lapId, ct));
    }

    /// <summary>
    /// Removes the lap with its telemetry, corners and leaderboard row. The driver's lifetime totals
    /// (SimUsers) stay: the distance was driven.
    /// </summary>
    public async Task<bool> DeleteAsync(Guid adminId, Guid lapId, CancellationToken ct = default)
    {
        var lap = await _db.TelemetryLaps.Include(l => l.Telemetry).Include(l => l.Corners).FirstOrDefaultAsync(l => l.Id == lapId, ct);
        if (lap == null) return false;

        _db.LapValidations.RemoveRange(await _db.LapValidations.Where(v => v.LapId == lapId).ToListAsync(ct));
        if (lap.Telemetry != null) _db.LapTelemetries.Remove(lap.Telemetry);
        _db.LapCorners.RemoveRange(lap.Corners);
        _db.TelemetryLaps.Remove(lap);

        // The upload record stays so Link's retry is still answered from it, and isn't listed as a lost lap.
        var uploads = await _db.LapUploads.Where(u => u.SessionId == lap.SessionId && u.LapNumber == lap.LapNumber).ToListAsync(ct);
        foreach (var upload in uploads) upload.Status = DeletedUploadStatus;
        await _db.SaveChangesAsync(ct);

        await _aggregates.RecomputeAsync(lap.SessionId, lap.LapTimeMs is { } gone ? new[] { gone } : null, lap.LapNumber, ct);
        _logger.LogInformation("Admin {AdminId} deleted lap {LapId} (number {LapNumber}, {LapTimeMs} ms) of session {SessionId}",
            adminId, lapId, lap.LapNumber, lap.LapTimeMs, lap.SessionId);
        return true;
    }

    private async Task<LapChangeResult> RecheckAsync(Guid lapId, Guid sessionId, int? oldTime, int? newTime, CancellationToken ct)
    {
        await _boards.OnLapProcessedAsync(lapId);
        await _aggregates.RecomputeAsync(sessionId, oldTime is { } gone && gone != newTime ? new[] { gone } : null, ct: ct);
        return new(LapChangeOutcome.Ok, await GetAsync(lapId, ct));
    }

    private void LogChange(Guid adminId, string what, Guid lapId, LapValues before, LapValues after) =>
        _logger.LogInformation(
            "Admin {AdminId} {Change} lap {LapId}: time {OldTime} -> {NewTime} ms, sectors {OldSectors} -> {NewSectors}, valid {OldValid} -> {NewValid}, kind {OldKind} -> {NewKind}",
            adminId, what, lapId, before.LapTimeMs, after.LapTimeMs, string.Join("/", before.SectorsMs), string.Join("/", after.SectorsMs),
            before.IsValid, after.IsValid, before.Kind, after.Kind);

    /// <summary>Uploads that were refused, or that have had ten minutes and still have no lap.</summary>
    private IQueryable<Domain.Entities.LapUpload> LostUploads()
    {
        var cutoff = DateTime.UtcNow - LapProblems.StuckAfter;
        return _db.LapUploads.AsNoTracking().Where(u => u.Status != DeletedUploadStatus
            && (u.Status == "rejected" || (u.Error != null && u.Error != "")
                || (u.ReceivedAt < cutoff && !_db.TelemetryLaps.Any(l => l.SessionId == u.SessionId && l.LapNumber == u.LapNumber))));
    }

    private static IQueryable<LapRow> WithProblem(IQueryable<LapRow> rows, string problem)
    {
        var problems = LapProblems.Define(DateTime.UtcNow);
        return rows.Where(problem == LapProblems.Any ? LapProblems.AnyOf(problems) : problems.Single(p => p.Key == problem).Is);
    }

    private static AdminLapDto ToDto(LapRow r, IReadOnlyList<string> problems)
    {
        var reasons = r.BoardReasons?.Split(',', StringSplitOptions.RemoveEmptyEntries) ?? Array.Empty<string>();
        return new AdminLapDto
        {
            Id = r.Id,
            SessionId = r.SessionId,
            Driver = new AdminLapDriverDto(r.UserId, r.Username),
            Sim = CatalogService.SourceSlug(r.Source),
            Track = r.Track,
            Car = r.Car,
            LapNumber = r.LapNumber,
            LapTimeMs = r.LapTimeMs,
            SectorsMs = new[] { r.Sector1Ms, r.Sector2Ms, r.Sector3Ms },
            IsValid = r.IsValid,
            Kind = r.Kind.ToString(),
            Status = r.Status.ToString().ToLowerInvariant(),
            Error = r.Error,
            RecordedAt = r.RecordedAt,
            DistanceM = r.DistanceM,
            TrackLengthM = r.TrackLengthM,
            MaxSpeedKmh = r.MaxSpeedKmh,
            Corners = r.CornerCount,
            HasTelemetry = r.HasTelemetry,
            ProcessorVersion = r.ProcessorVersion,
            SessionBestMs = r.SessionBestMs > 0 ? r.SessionBestMs : null,
            Board = r.HasBoard ? new AdminLapBoardDto(r.BoardEligible, reasons) : null,
            IsExcluded = reasons.Contains("excluded_by_admin"),
            Problems = problems,
            Edit = r.EditedAt is { } at ? new AdminLapEditDto(at, r.EditedBy) : null,
        };
    }
}
