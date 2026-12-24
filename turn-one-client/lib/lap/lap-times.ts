import type { LapRow } from "./view";

export interface TimedLap {
  number: number;
  timeMs: number;
  isBest: boolean;
  isValid: boolean;
  /** So much slower that it is only shown at the edge. */
  isOff: boolean;
}

/** A lap this much slower than the best was never a try: an out lap, a spin, a slow one. */
const OFF = 1.07;

/** The timed laps of a session, and the range that shows how the real ones differ, milliseconds. */
export function lapTimes(rows: LapRow[]): { laps: TimedLap[]; low: number; high: number } | null {
  const timed = rows.filter((r): r is LapRow & { timeMs: number } => r.timeMs !== null);
  if (!timed.length) return null;
  const quickest = Math.min(...timed.map((r) => r.timeMs));
  const laps = timed.map((r) => ({ number: r.number, timeMs: r.timeMs, isBest: r.isBest, isValid: r.isValid, isOff: r.timeMs > quickest * OFF }));
  const slowest = Math.max(...laps.filter((l) => !l.isOff).map((l) => l.timeMs));
  const room = (slowest - quickest) * 0.18 + 80;
  return { laps, low: quickest - room, high: slowest + room };
}

/** Round times inside a range for the rules of a chart, about four of them, milliseconds. */
export function timeRules(low: number, high: number): number[] {
  const step = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 60_000].find((s) => (high - low) / s <= 5) ?? 60_000;
  const rules: number[] = [];
  for (let ms = Math.ceil(low / step) * step; ms <= high; ms += step) rules.push(ms);
  return rules;
}
