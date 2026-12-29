using System.Security.Claims;
using System.Threading.Channels;
using Application.DTOs;
using Application.Interfaces;
using Domain.Enums;
using Infrastructure.Services;
using Infrastructure.Services.Laps;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace API.Controllers;

/// <summary>Every driver's laps: what is wrong with them, editing them by hand and repairing them.</summary>
[ApiController]
[Route("api/admin/laps")]
[Authorize(Roles = "ADMIN")]
[MessageOnBadInput]
public class AdminLapsController : ControllerBase
{
    private const int MaxLapIds = 500;
    private const int MaxLapsPerRepair = 5000;
    private static readonly TimeSpan SummaryPingTimeout = TimeSpan.FromMilliseconds(1500);
    private static readonly string[] Sorts = { "newest", "oldest", "fastest" };

    private readonly AdminLapService _laps;

    public AdminLapsController(AdminLapService laps) => _laps = laps;

    [HttpGet("summary")]
    public async Task<ActionResult<AdminLapSummaryDto>> Summary([FromServices] ITelemetryTickRepository ticks, CancellationToken ct)
    {
        // The page waits for this, so the archive gets less time than a repair gives it.
        var ping = ticks.PingAsync(SummaryPingTimeout);
        var summary = await _laps.SummaryAsync(ct);
        var reachable = await ping;
        return Ok(summary with { RawData = new RawDataStateDto(reachable, reachable ? null : "InfluxDB didn't answer.") });
    }

    [HttpGet]
    public async Task<ActionResult<AdminLapPageDto>> List(
        [FromQuery] string? problem, [FromQuery] string? sim, [FromQuery] string? search, [FromQuery] string? status,
        [FromQuery] Guid? sessionId, [FromQuery] string? sort, [FromQuery] int page = 1, [FromQuery] int pageSize = 50,
        CancellationToken ct = default)
    {
        problem = Blank(problem);
        if (problem != null && !IsProblem(problem)) return Message("Unknown problem.");

        SimSource? source = null;
        if (Blank(sim) != null && (source = CatalogService.ParseSource(sim)) == null) return Message("Unknown sim.");

        LapProcessingStatus? processing = null;
        if (Blank(status) != null)
        {
            if (!Enum.TryParse<LapProcessingStatus>(status, true, out var parsed) || int.TryParse(status, out _) || !Enum.IsDefined(parsed))
                return Message("Unknown status.");
            processing = parsed;
        }

        var order = Blank(sort) ?? "newest";
        if (!Sorts.Contains(order)) return Message("Unknown sort order.");

        var query = new LapListQuery(problem, source, search, processing, sessionId, order,
            Math.Clamp(page, 1, 1_000_000), Math.Clamp(pageSize, 1, 100));
        return Ok(await _laps.ListAsync(query, ct));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<AdminLapDto>> Get(Guid id, CancellationToken ct) =>
        await _laps.GetAsync(id, ct) is { } lap ? Ok(lap) : NoSuchLap();

    [HttpGet("{id:guid}/raw")]
    public async Task<ActionResult<LapRawDataDto>> Raw(
        Guid id, [FromServices] LapRebuilder rebuilder, [FromServices] ILogger<AdminLapsController> logger, CancellationToken ct)
    {
        var lap = await _laps.GetAsync(id, ct);
        if (lap == null) return NoSuchLap();
        if (!await rebuilder.CheckArchiveAsync()) return Ok(new LapRawDataDto("unreachable", 0));

        var session = await rebuilder.OpenAsync(lap.SessionId, ct);
        if (session == null) return NoSuchLap();
        try
        {
            var raw = await rebuilder.ReadAsync(session, lap.LapNumber);
            return Ok(raw == null ? new LapRawDataDto("none", 0) : new LapRawDataDto("found", raw.Ticks.Count));
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Could not read the raw ticks of lap {LapId}", id);
            return Ok(new LapRawDataDto("unreachable", 0));
        }
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<AdminLapDto>> Edit(Guid id, [FromBody] AdminLapEditRequest request, CancellationToken ct) =>
        ToResult(await _laps.EditAsync(AdminId(), id, request, ct));

    [HttpDelete("{id:guid}/edit")]
    public async Task<ActionResult<AdminLapDto>> UndoEdit(Guid id, CancellationToken ct) =>
        ToResult(await _laps.UndoEditAsync(AdminId(), id, ct));

    [HttpPut("{id:guid}/excluded")]
    public async Task<ActionResult<AdminLapDto>> SetExcluded(Guid id, [FromBody] LapExcludedRequest request, CancellationToken ct) =>
        request.IsExcluded is { } excluded
            ? ToResult(await _laps.SetExcludedAsync(AdminId(), id, excluded, ct))
            : Message("Say whether the lap is excluded.");

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct) =>
        await _laps.DeleteAsync(AdminId(), id, ct) ? NoContent() : NoSuchLap();

    [HttpPost("repair")]
    public async Task<ActionResult<LapRepairJobDto>> Repair(
        [FromBody] LapRepairRequestDto request,
        [FromServices] LapRepairJobStore store, [FromServices] Channel<LapRepairWork> queue, CancellationToken ct)
    {
        var problem = Blank(request.Problem);
        if ((request.LapIds == null) == (problem == null)) return Message("Give either the laps or a problem.");
        if (request.LapIds is { Length: 0 or > MaxLapIds }) return Message($"Choose between 1 and {MaxLapIds} laps.");
        if (problem != null && !IsProblem(problem)) return Message("Unknown problem.");

        if (store.TryCreate() is not { } jobId) return Conflict(new { message = "A repair is already running." });
        try
        {
            IReadOnlyList<Guid> ids;
            string? note = null;
            if (problem == null) ids = request.LapIds!.Distinct().ToList();
            else
            {
                var found = await _laps.IdsWithProblemAsync(problem, MaxLapsPerRepair + 1, ct);
                if (found.Count > MaxLapsPerRepair)
                    note = $"There are more than {MaxLapsPerRepair} laps with this problem; this repair takes the newest {MaxLapsPerRepair}.";
                ids = found.Take(MaxLapsPerRepair).ToList();
            }

            store.Update(jobId, j => { j.Total = ids.Count; j.Problem = note; });
            var job = store.Get(jobId)!;
            queue.Writer.TryWrite(new LapRepairWork(jobId, ids, request.Rebuild, AdminId()));
            return Accepted(job);
        }
        catch
        {
            store.Remove(jobId);
            throw;
        }
    }

    [HttpGet("repair")]
    public ActionResult<LapRepairJobDto> LatestRepair([FromServices] LapRepairJobStore store) =>
        store.Latest() is { } job ? Ok(job) : NoContent();

    [HttpGet("repair/{jobId:guid}")]
    public ActionResult<LapRepairJobDto> RepairJob(Guid jobId, [FromServices] LapRepairJobStore store) =>
        store.Get(jobId) is { } job ? Ok(job) : NotFound(new { message = "No such repair." });

    [HttpGet("uploads")]
    public async Task<ActionResult<LostUploadListDto>> LostUploads(CancellationToken ct) => Ok(await _laps.LostUploadsAsync(ct));

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;

    private static bool IsProblem(string key) => key == LapProblems.Any || LapProblems.Keys.Contains(key);

    private Guid AdminId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private BadRequestObjectResult Message(string message) => BadRequest(new { message });

    private NotFoundObjectResult NoSuchLap() => NotFound(new { message = "No such lap." });

    private ActionResult<AdminLapDto> ToResult(LapChangeResult result) => result.Outcome switch
    {
        LapChangeOutcome.Ok => Ok(result.Lap),
        LapChangeOutcome.NotFound => NoSuchLap(),
        LapChangeOutcome.NeverEdited => Conflict(new { message = result.Message }),
        _ => BadRequest(new { message = result.Message }),
    };

    /// <summary>Answers unreadable input with a sentence, ahead of the default validation response.</summary>
    private sealed class MessageOnBadInputAttribute : ActionFilterAttribute
    {
        public MessageOnBadInputAttribute() => Order = -3000;

        public override void OnActionExecuting(ActionExecutingContext context)
        {
            if (!context.ModelState.IsValid)
                context.Result = new BadRequestObjectResult(new { message = "The request couldn't be read." });
        }
    }
}
