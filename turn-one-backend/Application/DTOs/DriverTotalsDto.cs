namespace Application.DTOs;

/// <summary>Everything a driver has driven, added up. Open without an account, so it never carries a user id.</summary>
public sealed class DriverTotalsDto
{
    public Guid Id { get; init; }
    /// <summary>A stable pseudonym for a driver who chose to be anonymous on the boards.</summary>
    public string Username { get; init; } = "";
    public double TotalDistanceKm { get; init; }
    public int TotalLaps { get; init; }
    public int TotalSessions { get; init; }
    public float HighestSpeedKmh { get; init; }
    public long TotalPlayTimeSeconds { get; init; }
    public DateTime? LastSessionAt { get; init; }
}
