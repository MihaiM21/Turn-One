using Domain.Enums;

namespace Application.Telemetry;

/// <summary>
/// Keeps <c>lapDistM</c> what the protocol says it is: metres from the timing line. ACC and AC only tell how far
/// round their own spline the car is, and on some tracks that spline begins well away from the line (at
/// Silverstone 124 m past it). Where the line really is shows each time the lap clock restarts on it.
/// One per session; ticks go through it in time order, before anything else looks at them.
/// </summary>
public sealed class LapLine
{
    /// <summary>Closer than this the two are taken as the same place.</summary>
    public const float MinOffsetM = 10f;
    /// <summary>A clock that restarts further from the spline's start than this did so for another reason.</summary>
    private const float MaxOffsetFraction = 0.1f;
    /// <summary>A clock this young was at the line a moment ago.</summary>
    private const float FreshClockMs = 1_000f;
    /// <summary>Up to here in a lap a distance near the end of the track means "just behind the line".</summary>
    private const float StartOfLapMs = 5_000f;
    /// <summary>No lap is shorter, so a clock restarting earlier isn't the end of one.</summary>
    private const float MinLapMs = 20_000f;
    private const float MovingKmh = 30f;

    private readonly bool _isSpline;
    private bool _hasSeen;
    private float _lastClockMs = float.NaN;
    private bool _wasInPit;

    public LapLine(SimSource source) => _isSpline = source is SimSource.Acc or SimSource.Ac;

    /// <summary>Where the line is on the sim's own distance: negative when it comes before the spline's start. 0 when they agree.</summary>
    public float OffsetM { get; private set; }

    /// <summary>Rewrites the tick's distance as metres from the line. True when it changed.</summary>
    public bool Correct(TickV2 tick, float? trackLengthM)
    {
        if (!_isSpline) return false;

        var clock = tick.LapTimeMs;
        var isInPit = tick.Has(TickLayout.Pit) && tick.Pit >= 1;
        var restarted = _hasSeen ? _lastClockMs - clock > MinLapMs && !_wasInPit : true;
        var isAtLine = restarted && !isInPit && clock is > 0 and < FreshClockMs && tick.Speed > MovingKmh;
        _hasSeen = true;
        _lastClockMs = clock;
        _wasInPit = isInPit;

        var distance = tick.LapDistM;
        if (trackLengthM is not > 0 || float.IsNaN(distance)) return false;
        var length = trackLengthM.Value;

        if (isAtLine)
        {
            var line = distance - tick.Speed / 3.6f * clock / 1000f;
            if (line > length / 2) line -= length;
            if (MathF.Abs(line) < MinOffsetM) OffsetM = 0;
            else if (MathF.Abs(line) <= MaxOffsetFraction * length) OffsetM = line;
        }
        if (OffsetM == 0) return false;

        var fromLine = distance - OffsetM;
        if (clock < StartOfLapMs)
        {
            if (fromLine > length / 2) fromLine = MathF.Max(0, fromLine - length);
        }
        else if (fromLine < 0) fromLine += length;
        tick.V[TickLayout.LapDistM] = Math.Clamp(fromLine, 0, length);
        return true;
    }
}
