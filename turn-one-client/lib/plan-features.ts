export type PlanType = "BASIC" | "PRO" | "ELITE";

/**
 * What a paid plan adds to sim racing. Mirrors `Domain/PlanFeatures.cs` in the backend, which
 * enforces it; `lib/__tests__/plans.test.ts` fails when the two drift apart.
 *
 * A driver's own laps are free in full (every session kept, every channel), so nothing here is
 * about reading your own data.
 */
export interface SimRacingPlanFeatures {
    /** Read and compare other drivers' public laps. */
    compareOthers: boolean;
    /** Laps in one overlay or corner comparison. */
    maxOverlayLaps: number;
    coachingTips: boolean;
    coachingChat: boolean;
    overlayTokens: boolean;
    spectatePublic: boolean;
}

export const PLAN_FEATURES: Record<PlanType, SimRacingPlanFeatures> = {
    BASIC: {
        compareOthers: false,
        maxOverlayLaps: 2,
        coachingTips: false,
        coachingChat: false,
        overlayTokens: false,
        spectatePublic: false,
    },
    PRO: {
        compareOthers: true,
        maxOverlayLaps: 8,
        coachingTips: true,
        coachingChat: false,
        overlayTokens: true,
        spectatePublic: true,
    },
    ELITE: {
        compareOthers: true,
        maxOverlayLaps: 8,
        coachingTips: true,
        coachingChat: true,
        overlayTokens: true,
        spectatePublic: true,
    },
};

export function planFeatures(plan: PlanType | string | null | undefined): SimRacingPlanFeatures {
    if (plan && plan in PLAN_FEATURES) return PLAN_FEATURES[plan as PlanType];
    return PLAN_FEATURES.BASIC;
}
