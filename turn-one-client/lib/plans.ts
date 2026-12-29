import type { PlanType } from "@/lib/plan-features";

/**
 * The plans as we describe them to people: pricing page, account page and JSON-LD all read from here.
 * Only list what exists today. `lib/__tests__/plans.test.ts` checks prices, tokens and paid features
 * against the backend (`Domain/Entities/PlanDetails.cs`, `Domain/PlanFeatures.cs`).
 */
export interface PlanCopy {
  type: PlanType;
  name: string;
  /** USD a month. */
  price: string;
  tokens: number;
  tagline: string;
  includes: string[];
  /** Shown crossed out on the free plan, so nobody has to guess what is paid. */
  excludes: string[];
}

export const PLANS: PlanCopy[] = [
  {
    type: "BASIC",
    name: "Enthusiast",
    price: "0",
    tokens: 30,
    tagline: "Your own laps, in full. No credit card.",
    includes: [
      "Every lap you drive recorded and kept",
      "Every channel your sim sends: speed, pedals, steering, g, tyres, fuel",
      "Where you gained and lost time, corner by corner",
      "Any two of your own laps side by side",
      "Verified leaderboards and your driver page",
      "F1 Archive: telemetry from past sessions",
    ],
    excludes: ["Other drivers' laps", "Coaching tips", "OBS overlays and spectating"],
  },
  {
    type: "PRO",
    name: "Professional",
    price: "9.99",
    tokens: 100,
    tagline: "Measure yourself against other drivers.",
    includes: [
      "Everything in Enthusiast",
      "Up to 8 laps at once, including other drivers'",
      "Coaching tips for each lap",
      "OBS overlays for your stream",
      "Watch public live sessions",
      "Make your own sessions public",
    ],
    excludes: [],
  },
  {
    type: "ELITE",
    name: "Elite",
    price: "19.99",
    tokens: 250,
    tagline: "Professional, plus the coach chat when it launches.",
    includes: ["Everything in Professional", "Coach chat about any lap, when it launches"],
    excludes: [],
  },
];

export const tokensLine = (plan: PlanCopy) => `${plan.tokens} tokens a month`;

export const planCopy = (type: string): PlanCopy => PLANS.find((p) => p.type === type) ?? PLANS[0];
