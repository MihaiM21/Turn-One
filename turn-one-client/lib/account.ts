import type { PlanType } from "@/lib/plan-features";

export const SHORTEST_PASSWORD = 6;

export function passwordProblem(next: string, repeated: string): string | null {
  if (next !== repeated) return "The new passwords don’t match.";
  if (next.length < SHORTEST_PASSWORD) return `The new password needs at least ${SHORTEST_PASSWORD} characters.`;
  return null;
}

/** As the server's `PlanType` enum numbers them. */
export const PLAN_NUMBERS: Record<PlanType, number> = { BASIC: 0, PRO: 1, ELITE: 2 };

export const isUpgrade = (from: PlanType, to: PlanType) => PLAN_NUMBERS[to] > PLAN_NUMBERS[from];
