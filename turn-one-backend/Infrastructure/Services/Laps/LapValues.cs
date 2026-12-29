using System.Text.Json;
using Domain.Entities;
using Domain.Enums;

namespace Infrastructure.Services.Laps;

/// <summary>The values of a lap an admin can change by hand.</summary>
public sealed record LapValues(int? LapTimeMs, int?[] SectorsMs, bool IsValid, LapKind Kind)
{
    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() },
    };

    public static LapValues Of(TelemetryLap lap) => new(lap.LapTimeMs, lap.SectorsMs, lap.IsValid, lap.Kind);

    public void ApplyTo(TelemetryLap lap)
    {
        lap.LapTimeMs = LapTimeMs;
        lap.Sector1Ms = SectorsMs[0];
        lap.Sector2Ms = SectorsMs[1];
        lap.Sector3Ms = SectorsMs[2];
        lap.IsValid = IsValid;
        lap.Kind = Kind;
    }

    public string ToJson() => JsonSerializer.Serialize(this, Json);

    public static LapValues FromJson(string json) => JsonSerializer.Deserialize<LapValues>(json, Json)!;
}
