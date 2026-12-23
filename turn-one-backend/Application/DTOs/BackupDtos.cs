namespace Application.DTOs;

public static class BackupPartIds
{
    public const string Postgres = "postgres";
    public const string Influx = "influx";
    public const string Uploads = "uploads";

    /// <summary>The order sources are listed and backed up in.</summary>
    public static readonly IReadOnlyList<string> All = new[] { Postgres, Influx, Uploads };
}

public static class BackupStates
{
    public const string Waiting = "waiting";
    public const string Running = "running";
    /// <summary>An uploaded file is being read.</summary>
    public const string Checking = "checking";
    public const string Ready = "ready";
    public const string Done = "done";
    public const string Failed = "failed";
    public const string Skipped = "skipped";
}

public static class BackupOrigins
{
    public const string Made = "made";
    public const string Uploaded = "uploaded";
    public const string Copied = "copied";
    public const string BeforeRestore = "before_restore";
}

public class BackupRestoreDto
{
    public bool IsPossible { get; set; }
    public string? Problem { get; set; }
}

public class BackupOverviewDto
{
    public List<BackupSourceDto> Sources { get; set; } = new();
    public List<BackupDto> Backups { get; set; } = new();
    public int Keep { get; set; }
    public long? FreeBytes { get; set; }
}

public class BackupSourceDto
{
    public string Id { get; set; } = "";
    public bool IsAvailable { get; set; }
    public string? Problem { get; set; }
    public long? SizeBytes { get; set; }
    public string? Detail { get; set; }
}

public class BackupDto
{
    public string Id { get; set; } = "";
    public string State { get; set; } = BackupStates.Running;
    public bool IsComplete { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? FinishedAt { get; set; }
    public string CreatedBy { get; set; } = "";
    public long SizeBytes { get; set; }
    public string? Sha256 { get; set; }
    public string? Problem { get; set; }
    public List<BackupPartDto> Parts { get; set; } = new();
    public string Origin { get; set; } = BackupOrigins.Made;
    public string? OriginDetail { get; set; }
    public string? TurnOneVersion { get; set; }
    /// <summary>The moment the data is from, which for an uploaded file is not when it arrived. Null when not known.</summary>
    public DateTime? DataFrom { get; set; }
    public BackupRestoreDto Restore { get; set; } = new();
}

public class BackupPartDto
{
    public string Id { get; set; } = "";
    public string State { get; set; } = BackupStates.Waiting;
    public long? SizeBytes { get; set; }
    public string? Problem { get; set; }
}

public class CreateBackupRequest
{
    public List<string?>? Parts { get; set; }
}

public class BackupDownloadRequest
{
    public string? Password { get; set; }
}

public class BackupDownloadLinkDto
{
    public string Url { get; set; } = "";
}

public class StartUploadRequest
{
    public string? FileName { get; set; }
    public long? SizeBytes { get; set; }
}

public class StartedUploadDto
{
    public string Id { get; set; } = "";
    public int ChunkBytes { get; set; }
}

public class CopyBackupRequest
{
    public string? Password { get; set; }
    public CopyPostgresDto? Postgres { get; set; }
    public CopyInfluxDto? Influx { get; set; }
}

public class CopyPostgresDto
{
    public string? Host { get; set; }
    public int? Port { get; set; }
    public string? Database { get; set; }
    public string? Username { get; set; }
    public string? Password { get; set; }
    public string? Ssl { get; set; }
}

public class CopyInfluxDto
{
    public string? Url { get; set; }
    public string? Token { get; set; }
}
