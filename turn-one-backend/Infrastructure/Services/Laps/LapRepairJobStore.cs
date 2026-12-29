using Application.DTOs;

namespace Infrastructure.Services.Laps;

/// <summary>A queued repair: the laps were chosen when it was asked for.</summary>
public sealed record LapRepairWork(Guid JobId, IReadOnlyList<Guid> LapIds, bool Rebuild, Guid AdminId);

/// <summary>Repair jobs in memory, one running at a time. A restart forgets them.</summary>
public sealed class LapRepairJobStore
{
    public const int MaxResults = 500;
    private const int MaxKept = 20;

    private readonly object _lock = new();
    private readonly List<LapRepairJobDto> _jobs = new();

    /// <summary>A new queued job, or null when one is already queued or running.</summary>
    public Guid? TryCreate()
    {
        lock (_lock)
        {
            if (_jobs.Any(j => j.State is "queued" or "running")) return null;
            var job = new LapRepairJobDto { Id = Guid.NewGuid(), StartedAt = DateTime.UtcNow };
            _jobs.Add(job);
            if (_jobs.Count > MaxKept) _jobs.RemoveAt(0);
            return job.Id;
        }
    }

    public void Remove(Guid id)
    {
        lock (_lock) _jobs.RemoveAll(j => j.Id == id);
    }

    public void Update(Guid id, Action<LapRepairJobDto> change)
    {
        lock (_lock)
        {
            var job = _jobs.FirstOrDefault(j => j.Id == id);
            if (job != null) change(job);
        }
    }

    public void Add(Guid id, LapRepairResultDto result) => Update(id, job =>
    {
        job.Done++;
        if (result.Outcome == "fixed") job.Fixed++;
        else if (result.Outcome == "improved") job.Improved++;
        else if (result.Outcome == "unchanged") job.Unchanged++;
        else job.Failed++;
        job.Results.Add(result);
        if (job.Results.Count > MaxResults) job.Results.RemoveAt(0);
    });

    /// <summary>A copy, safe to serialise while the job goes on.</summary>
    public LapRepairJobDto? Get(Guid id)
    {
        lock (_lock) return Copy(_jobs.FirstOrDefault(j => j.Id == id));
    }

    public LapRepairJobDto? Latest()
    {
        lock (_lock) return Copy(_jobs.LastOrDefault());
    }

    private static LapRepairJobDto? Copy(LapRepairJobDto? j) => j == null ? null : new LapRepairJobDto
    {
        Id = j.Id, State = j.State, Total = j.Total, Done = j.Done, Fixed = j.Fixed, Improved = j.Improved,
        Unchanged = j.Unchanged, Failed = j.Failed, Results = j.Results.ToList(), StartedAt = j.StartedAt,
        FinishedAt = j.FinishedAt, Problem = j.Problem,
    };
}
