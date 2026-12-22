import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { FAQ } from "@/components/landing/data";
import { PLAN_FEATURES, type PlanType } from "@/lib/plan-features";
import { PLANS } from "@/lib/plans";

/**
 * PBI-005: the pricing page, the FAQ and the backend say the same thing. The backend enforces the
 * plans, so its source is the reference here.
 */
const backend = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../../turn-one-backend/${path}`, import.meta.url)), "utf8");

const details = backend("Domain/Entities/PlanDetails.cs");
const features = backend("Domain/PlanFeatures.cs");

const detail = (type: PlanType, field: string) => {
  const block = details.split(`Type = PlanType.${type},`)[1]?.split("};")[0] ?? "";
  return Number(block.match(new RegExp(`${field} = ([0-9.]+)m?`))?.[1]);
};
const feature = (type: PlanType, field: string) =>
  features.split(`PlanType.${type} => new(`)[1]?.split("),")[0].match(new RegExp(`${field}: (\\w+)`))?.[1];

describe("plans", () => {
  it.each(PLANS)("$name shows the price and tokens the backend gives", (plan) => {
    expect(Number(plan.price)).toBe(detail(plan.type, "MonthlyPrice"));
    expect(plan.tokens).toBe(detail(plan.type, "MonthlyTokens"));
  });

  it.each(Object.keys(PLAN_FEATURES) as PlanType[])("%s features match the backend", (type) => {
    const f = PLAN_FEATURES[type];
    expect(feature(type, "MaxOverlayLaps")).toBe(String(f.maxOverlayLaps));
    expect(feature(type, "CompareOthers")).toBe(String(f.compareOthers));
    expect(feature(type, "CoachingTips")).toBe(String(f.coachingTips));
    expect(feature(type, "CoachingChat")).toBe(String(f.coachingChat));
    expect(feature(type, "OverlayTokens")).toBe(String(f.overlayTokens));
    expect(feature(type, "SpectatePublic")).toBe(String(f.spectatePublic));
  });

  it("says in the FAQ that your own laps are free", () => {
    const cost = FAQ.find((f) => f.q === "What does it cost?");
    expect(cost?.a).toMatch(/your own laps.*free/i);
  });

  it("sells three plans and nothing that does not exist", () => {
    expect(PLANS.map((p) => p.type)).toEqual(["BASIC", "PRO", "ELITE"]);
    const all = JSON.stringify(PLANS).toLowerCase();
    for (const claim of ["unlimited", "revenue", "white-label", "4k", "priority", "spotlight"]) expect(all).not.toContain(claim);
  });
});
