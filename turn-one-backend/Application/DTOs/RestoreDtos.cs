namespace Application.DTOs;

public static class RestoreStates
{
    public const string Waiting = "waiting";
    public const string Running = "running";
    public const string Done = "done";
    public const string Failed = "failed";
    public const string Undone = "undone";
}

public static class RestoreSteps
{
    public const string Saving = "saving";
    public const string Checking = "checking";
    public const string Preparing = "preparing";
    public const string Accounts = "accounts";
    public const string Raw = "raw";
    public const string Files = "files";
    public const string Finishing = "finishing";
}

public class RestoreRequest
{
    public string? Password { get; set; }
    public List<string?>? Parts { get; set; }
    public bool? SafetyBackup { get; set; }
}

public class RestoreJobDto
{
    public string Id { get; set; } = "";
    public string BackupId { get; set; } = "";
    public string State { get; set; } = RestoreStates.Running;
    public string? Step { get; set; }
    public List<RestorePartDto> Parts { get; set; } = new();
    public bool IsClosed { get; set; }
    public bool IsChanged { get; set; }
    public string? Problem { get; set; }
    public string? SafetyBackupId { get; set; }
    public bool MustSignIn { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime? FinishedAt { get; set; }
}

public class RestorePartDto
{
    public string Id { get; set; } = "";
    public string State { get; set; } = RestoreStates.Waiting;
}
