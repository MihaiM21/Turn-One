import { afterEach, describe, expect, it, vi } from "vitest";

import { lastFourWeeks } from "@/lib/simracing/four-weeks";

const session = (startedAt: string, lapCount = 1) => ({ startedAt, lapCount });
const lapsAgo = (days: number[] | undefined, ago: number) => days?.[27 - ago];

describe("the last four weeks", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is nothing without sessions or laps", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    expect(lastFourWeeks([], now)).toBeNull();
    expect(lastFourWeeks([session("2026-12-23T10:00:00Z", 0), session("not a date", 3)], now)).toBeNull();
  });

  it("adds up the laps of a day and leaves out what is older than 28 days or in the future", () => {
    vi.stubEnv("TZ", "UTC");
    const weeks = lastFourWeeks(
      [
        session("2026-12-23T08:00:00Z", 4),
        session("2026-12-23T09:00:00Z", 2),
        session("2026-11-26T12:00:00Z", 5),
        session("2026-11-25T23:59:00Z", 7),
        session("2026-12-24T00:01:00Z", 9),
      ],
      new Date("2026-12-23T12:00:00Z"),
    );
    expect(weeks?.days).toHaveLength(28);
    expect(lapsAgo(weeks?.days, 0)).toBe(6);
    expect(lapsAgo(weeks?.days, 27)).toBe(5);
    expect(weeks?.total).toBe(11);
  });

  it.each([
    ["UTC", 1],
    ["Europe/Bucharest", 0],
    ["America/Los_Angeles", 1],
  ])("takes days from the clock in %s", (zone, ago) => {
    vi.stubEnv("TZ", zone);
    const weeks = lastFourWeeks([session("2026-12-22T23:00:00Z")], new Date("2026-12-23T12:00:00Z"));
    expect(lapsAgo(weeks?.days, ago)).toBe(1);
  });

  it.each([
    // The clock goes forward on 29 March and back on 25 October.
    ["2026-03-28T23:30:00+02:00", "2026-03-30T00:30:00+03:00"],
    ["2026-10-24T23:30:00+03:00", "2026-10-26T00:30:00+02:00"],
  ])("counts calendar days across a clock change", (before, after) => {
    vi.stubEnv("TZ", "Europe/Bucharest");
    const weeks = lastFourWeeks([session(before)], new Date(after));
    expect(lapsAgo(weeks?.days, 2)).toBe(1);
  });
});
