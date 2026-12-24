namespace Application.DTOs;

public sealed record AdminLapDriverDto(Guid Id, string Username);

public sealed record AdminLapBoardDto(bool IsEligible, string[] Reasons);

public sealed record AdminLapEditDto(DateTime At, string? By);

public sealed record AdminLapDto
{
    public required Guid Id { get; init; }
    public required Guid SessionId { get; init; }
    public required AdminLapDriverDto Driver { get; init; }
    public required string Sim { get; init; }
    public required string Track { get; init; }
    public required string Car { get; init; }
    public required int LapNumber { get; init; }
    public int? LapTimeMs { get; init; }
    public required int?[] SectorsMs { get; init; }
    public bool IsValid { get; init; }
    public required string Kind { get; init; }
    public required string Status { get; init; }
    public string? Error { get; init; }
    public DateTime RecordedAt { get; init; }
    public float? DistanceM { get; init; }
    public float? TrackLengthM { get; init; }
    public float MaxSpeedKmh { get; init; }
    public int Corners { get; init; }
    public bool HasTelemetry { get; init; }
    public int? ProcessorVersion { get; init; }
    public int? SessionBestMs { get; init; }
    public AdminLapBoardDto? Board { get; init; }
    public bool IsExcluded { get; init; }
    public required IReadOnlyList<string> Problems { get; init; }
    public AdminLapEditDto? Edit { get; init; }
}

public sealed record AdminLapPageDto(IReadOnlyList<AdminLapDto> Items, int Total, int Page, int PageSize);

public sealed record LapProblemCountDto(string Key, int Count);

public sealed record RawDataStateDto(bool IsReachable, string? Problem);

public sealed record AdminLapSummaryDto(int TotalLaps, int LapsWithProblems, IReadOnlyList<LapProblemCountDto> Problems, int LostUploads, RawDataStateDto RawData);

public sealed record LapRawDataDto(string State, int Ticks);

public sealed record LostUploadDto(Guid Id, AdminLapDriverDto? Driver, Guid SessionId, int LapNumber, string Status, string? Error, int SizeBytes, int TickCount, DateTime ReceivedAt);

public sealed record LostUploadListDto(IReadOnlyList<LostUploadDto> Items, int Total);

public sealed class AdminLapEditRequest
{
    public int? LapTimeMs { get; set; }
    public int?[]? SectorsMs { get; set; }
    public bool? IsValid { get; set; }
    public string? Kind { get; set; }
}

public sealed class LapExcludedRequest
{
    public bool? IsExcluded { get; set; }
}

public sealed class LapRepairRequestDto
{
    public Guid[]? LapIds { get; set; }
    public string? Problem { get; set; }
    public bool Rebuild { get; set; }
}

public sealed record LapRepairResultDto(Guid LapId, string Driver, string Track, int LapNumber, string Outcome, string? Note, IReadOnlyList<string> ProblemsLeft);

public sealed class LapRepairJobDto
{
    public Guid Id { get; set; }
    public string State { get; set; } = "queued";
    public int Total { get; set; }
    public int Done { get; set; }
    public int Fixed { get; set; }
    public int Improved { get; set; }
    public int Unchanged { get; set; }
    public int Failed { get; set; }
    public List<LapRepairResultDto> Results { get; set; } = new();
    public DateTime StartedAt { get; set; }
    public DateTime? FinishedAt { get; set; }
    public string? Problem { get; set; }
}
