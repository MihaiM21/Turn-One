using Domain.Enums;

namespace Domain;

/// <summary>
/// What a paid plan adds to sim racing (plan decision D5, PBI-005). A driver's own laps are free in
/// full: every session kept, every channel stored and readable. These gates only cover what a plan
/// adds on top of that. The client mirrors them in <c>lib/plan-features.ts</c>.
/// </summary>
/// <param name="CompareOthers">Read and compare other drivers' public laps.</param>
/// <param name="MaxOverlayLaps">Laps in one overlay or corner comparison.</param>
/// <param name="CoachingTips">Tips for a lap.</param>
/// <param name="CoachingChat">Coach chat.</param>
/// <param name="OverlayTokens">OBS overlays.</param>
/// <param name="SpectatePublic">Watch public live sessions.</param>
public record SimRacingPlanFeatures(
    bool CompareOthers,
    int MaxOverlayLaps,
    bool CoachingTips,
    bool CoachingChat,
    bool OverlayTokens,
    bool SpectatePublic
);

public static class PlanFeatures
{
    public static SimRacingPlanFeatures SimRacing(PlanType plan) => plan switch
    {
        PlanType.BASIC => new(
            CompareOthers: false,
            MaxOverlayLaps: 2,
            CoachingTips: false,
            CoachingChat: false,
            OverlayTokens: false,
            SpectatePublic: false
        ),
        PlanType.PRO => new(
            CompareOthers: true,
            MaxOverlayLaps: 8,
            CoachingTips: true,
            CoachingChat: false,
            OverlayTokens: true,
            SpectatePublic: true
        ),
        PlanType.ELITE => new(
            CompareOthers: true,
            MaxOverlayLaps: 8,
            CoachingTips: true,
            CoachingChat: true,
            OverlayTokens: true,
            SpectatePublic: true
        ),
        _ => SimRacing(PlanType.BASIC)
    };

    /// <summary>
    /// The plan that decides which telemetry channels a reader sees. Owners read everything Link
    /// recorded for them; a plan only limits what is read from other drivers' laps.
    /// </summary>
    public static PlanType ChannelPlan(PlanType plan, bool ownsLap) => ownsLap ? PlanType.ELITE : plan;
}
