using Application.Telemetry;
using Domain.Enums;
using Domain.Telemetry;
using FluentAssertions;
using Infrastructure.Services;
using Infrastructure.Services.Laps;

namespace Tests.Infrastructure;

/// <summary>Each admin check, with a lap that has the problem and laps that don't.</summary>
public class LapProblemsTests
{
    private static readonly DateTime Now = new(2026, 12, 23, 12, 0, 0, DateTimeKind.Utc);

    private sealed class Lap
    {
        public LapProcessingStatus Status = LapProcessingStatus.Processed;
        public LapKind Kind = LapKind.Flying;
        public bool Valid = true, Telemetry = true, Corners = true, Board = true, Eligible = true, TimeSetByValidLap;
        public int? Time = 90_000, S1 = 30_000, S2 = 30_000, S3 = 30_000, ProcessorVersion = LapProcessor.Version, BoardVersion = LapValidator.Version, BoardTime = 90_000;
        public float? Distance = 4000, Length = 4000;
        public float MaxSpeed = 250;
        public int Best = 90_000;
        public TimeSpan Age = TimeSpan.FromHours(1);

        public LapRow Row() => new()
        {
            Status = Status, Kind = Kind, IsValid = Valid, HasTelemetry = Telemetry, HasCorners = Corners, HasBoard = Board,
            BoardEligible = Eligible, TimeSetByValidLap = TimeSetByValidLap, LapTimeMs = Time, Sector1Ms = S1, Sector2Ms = S2, Sector3Ms = S3,
            ProcessorVersion = ProcessorVersion, BoardVersion = Board ? BoardVersion : null, BoardLapTimeMs = Board ? BoardTime : null,
            DistanceM = Distance, TrackLengthM = Length, SessionLengthM = Length, MaxSpeedKmh = MaxSpeed, SessionBestMs = Best,
            CreatedAt = Now - Age,
        };
    }

    private static List<string> ProblemsOf(Action<Lap>? change = null)
    {
        var lap = new Lap();
        change?.Invoke(lap);
        var row = lap.Row();
        return LapProblems.Define(Now).Where(p => p.Is.Compile()(row)).Select(p => p.Key).ToList();
    }

    [Fact]
    public void A_Healthy_Lap_Has_No_Problems() => ProblemsOf().Should().BeEmpty();

    [Fact]
    public void The_Keys_Are_Defined_In_Order() => LapProblems.Define(Now).Select(p => p.Key).Should().Equal(LapProblems.Keys);

    [Fact]
    public void Status_Checks()
    {
        ProblemsOf(l => l.Status = LapProcessingStatus.Failed).Should().Contain("failed");
        ProblemsOf(l => { l.Status = LapProcessingStatus.Pending; l.Age = TimeSpan.FromMinutes(11); }).Should().Contain("stuck");
        ProblemsOf(l => { l.Status = LapProcessingStatus.Pending; l.Age = TimeSpan.FromMinutes(9); }).Should().NotContain("stuck");
        ProblemsOf(l => l.Status = LapProcessingStatus.Legacy).Should().Contain("no_telemetry");
        ProblemsOf(l => l.Telemetry = false).Should().Contain("no_telemetry");
        ProblemsOf(l => { l.Status = LapProcessingStatus.Skipped; l.Telemetry = false; l.Valid = false; l.Best = 0; }).Should().BeEmpty();
        ProblemsOf(l => l.ProcessorVersion = 1).Should().Contain("old_version");
        ProblemsOf(l => l.ProcessorVersion = null).Should().Contain("old_version");
        ProblemsOf(l => { l.Status = LapProcessingStatus.Skipped; l.ProcessorVersion = 1; }).Should().NotContain("old_version");
    }

    [Fact]
    public void Value_Checks()
    {
        ProblemsOf(l => l.Time = 30).Should().Contain("bad_time");
        ProblemsOf(l => l.Time = null).Should().Contain("bad_time");
        ProblemsOf(l => { l.Time = 30; l.Valid = false; }).Should().NotContain("bad_time");

        ProblemsOf(l => l.S3 = 30_100).Should().Contain("sectors");
        ProblemsOf(l => l.S3 = 29_900).Should().Contain("sectors");
        ProblemsOf(l => l.S3 = 30_050).Should().NotContain("sectors");
        ProblemsOf(l => l.S3 = null).Should().NotContain("sectors");
        ProblemsOf(l => { l.S3 = 31_000; l.Valid = false; l.Best = 0; }).Should().NotContain("sectors");

        ProblemsOf(l => l.Distance = 3800).Should().Contain("distance");
        ProblemsOf(l => l.Distance = 4200).Should().Contain("distance");
        ProblemsOf(l => l.Distance = 3900).Should().NotContain("distance");
        ProblemsOf(l => { l.Distance = 2000; l.Kind = LapKind.InLap; l.Valid = false; l.Best = 0; }).Should().NotContain("distance");
        ProblemsOf(l => { l.Distance = 2000; l.Length = null; }).Should().NotContain("distance");

        ProblemsOf(l => l.MaxSpeed = 500).Should().Contain("speed");
        ProblemsOf(l => l.MaxSpeed = 420).Should().NotContain("speed");

        ProblemsOf(l => l.Corners = false).Should().Contain("no_corners");
        ProblemsOf(l => { l.Corners = false; l.Valid = false; l.Best = 0; }).Should().NotContain("no_corners");
    }

    [Fact]
    public void Leaderboard_Check()
    {
        ProblemsOf(l => l.Board = false).Should().Contain("board");
        ProblemsOf(l => l.BoardVersion = 1).Should().Contain("board");
        ProblemsOf(l => l.BoardTime = 91_000).Should().Contain("board");
        ProblemsOf(l => l.BoardTime = null).Should().Contain("board");
        ProblemsOf(l => { l.Valid = false; l.Best = 0; }).Should().Contain("board", "the board still ranks it");
        ProblemsOf(l => { l.Valid = false; l.Eligible = false; l.Best = 0; }).Should().NotContain("board");
        ProblemsOf(l => { l.Board = false; l.Status = LapProcessingStatus.Failed; }).Should().NotContain("board");
    }

    [Fact]
    public void Session_Best_Check()
    {
        ProblemsOf(l => l.Best = 91_000).Should().Contain("session_best");
        ProblemsOf(l => l.Best = 0).Should().Contain("session_best");
        ProblemsOf(l => l.Best = 30).Should().Contain("session_best", "an impossible best gives way to any real lap");
        ProblemsOf(l => l.Best = 89_000).Should().NotContain("session_best");
        ProblemsOf(l => { l.Best = 91_000; l.Kind = LapKind.InLap; }).Should().NotContain("session_best");
        ProblemsOf(l => { l.Valid = false; l.Eligible = false; }).Should().Contain("session_best");
        ProblemsOf(l => { l.Valid = false; l.Eligible = false; l.TimeSetByValidLap = true; }).Should().NotContain("session_best");
        ProblemsOf(l => { l.Valid = false; l.Eligible = false; l.Best = 89_000; }).Should().NotContain("session_best");
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData(19_999, null)]
    [InlineData(20_000, null)]
    [InlineData(20_000, 0f)]
    [InlineData(39_999, 4000f)]
    [InlineData(40_000, 4000f)]
    [InlineData(70_039, 7004f)]
    [InlineData(70_040, 7004f)]
    [InlineData(54_124, 5412.5f)]
    [InlineData(54_125, 5412.5f)]
    [InlineData(20_000, 500f)]
    public void Bad_Time_Agrees_With_Lap_Plausibility(int? time, float? length) =>
        ProblemsOf(l => { l.Time = time; l.Length = length; l.S1 = null; }).Contains("bad_time")
            .Should().Be(!LapPlausibility.IsPlausible(time, length));

    [Theory]
    [InlineData(30_000, 30_000, 30_000, 90_000, 4000f, 4000f, 250f)]
    [InlineData(30_000, 30_000, 30_051, 90_000, 3880f, 4000f, 420f)]
    [InlineData(30_000, 30_000, 29_949, 90_000, 3879f, 4000f, 421f)]
    [InlineData(30_000, 30_000, 29_950, 90_000, 4120f, 4000f, 250f)]
    [InlineData(0, 30_000, 30_000, 90_000, 4121f, 4000f, 250f)]
    [InlineData(null, 30_000, 30_000, 90_000, 4000f, null, 250f)]
    public void Sector_Distance_And_Speed_Checks_Agree_With_The_Validator(int? s1, int? s2, int? s3, int time, float? distance, float? length, float speed)
    {
        var reasons = LapValidator.Check(new LapValidationInput(LapProcessingStatus.Processed, LapKind.Flying, true, time,
            new[] { s1, s2, s3 }, distance, length, speed));
        var problems = ProblemsOf(l => { (l.S1, l.S2, l.S3, l.Time, l.Distance, l.Length, l.MaxSpeed) = (s1, s2, s3, time, distance, length, speed); });

        problems.Contains("sectors").Should().Be(reasons.Contains("sector_sum_mismatch"));
        problems.Contains("distance").Should().Be(reasons.Contains("distance_short") || reasons.Contains("distance_long"));
        problems.Contains("speed").Should().Be(reasons.Contains("speed_implausible"));
    }
}
