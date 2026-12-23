import type { SimSession } from "./api";

const DAYS = 28;
const DAY_MS = 86_400_000;

/** The day of a moment by the driver's own clock, counted so that a clock change can't stretch or shrink it. */
const dayNumber = (at: Date) => Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / DAY_MS;

/**
 * Laps on each of the last 28 days, the oldest first and today last. A session counts on the day it began.
 * Null when there is no lap in them.
 */
export function lastFourWeeks(sessions: readonly Pick<SimSession, "startedAt" | "lapCount">[], now: Date): { days: number[]; total: number } | null {
  const days = Array<number>(DAYS).fill(0);
  let total = 0;
  for (const { startedAt, lapCount } of sessions) {
    const ago = dayNumber(now) - dayNumber(new Date(startedAt));
    // A date that can't be read gives NaN, which fails both.
    if (!(ago >= 0 && ago < DAYS) || !(lapCount > 0)) continue;
    days[DAYS - 1 - ago] += lapCount;
    total += lapCount;
  }
  return total ? { days, total } : null;
}
