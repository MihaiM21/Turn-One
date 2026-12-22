namespace Domain.Telemetry;

/// <summary>
/// The one rule for comparing the ids sims use for tracks and cars. The same ACC circuit has arrived as
/// "Paul_Ricard" and as "paul_ricard", so ids are compared trimmed and in lower case. Nothing else is
/// touched: "123:oval" and "123:road" are different layouts and stay different.
/// </summary>
public static class SimIds
{
    /// <summary>The id to look up and store by, or null when there is none.</summary>
    public static string? Normalize(string? id) =>
        string.IsNullOrWhiteSpace(id) ? null : id.Trim().ToLowerInvariant();
}
