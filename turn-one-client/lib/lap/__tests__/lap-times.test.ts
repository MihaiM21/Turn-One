import { describe, expect, it } from "vitest";

import { lapTimes, timeRules } from "@/lib/lap/lap-times";
import type { LapRow } from "@/lib/lap/view";

const row = (number: number, timeMs: number | null, more: Partial<LapRow> = {}): LapRow => ({
  number,
  timeMs,
  sectorsMs: [],
  isBest: false,
  isShown: false,
  isRef: false,
  isValid: true,
  ...more,
});

describe("the times of a session", () => {
  it("makes room for the real laps and leaves slow ones at the edge", () => {
    const times = lapTimes([row(1, 168_000), row(2, 124_500), row(3, 124_000, { isBest: true }), row(4, null)])!;
    expect(times.laps.map((l) => [l.number, l.isOff])).toEqual([[1, true], [2, false], [3, false]]);
    expect(times.low).toBeLessThan(124_000);
    expect(times.high).toBeGreaterThan(124_500);
    expect(times.high).toBeLessThan(126_000);
  });

  it("puts its rules on round times", () => {
    expect(timeRules(125_480, 126_530)).toEqual([125_500, 126_000, 126_500]);
    expect(timeRules(125_450, 125_900)).toEqual([125_500, 125_600, 125_700, 125_800, 125_900]);
    for (const [low, high] of [[90_000, 90_160], [80_000, 86_000], [60_000, 400_000]]) expect(timeRules(low, high).length).toBeGreaterThan(0);
  });

  it("works for a single lap, and for none", () => {
    const one = lapTimes([row(1, 124_000)])!;
    expect(one.high).toBeGreaterThan(one.low);
    expect(lapTimes([row(1, null)])).toBeNull();
  });
});
