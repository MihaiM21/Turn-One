import { describe, expect, it } from "vitest";

import { firstPair, lastTrack, makeReference, orderedLapIds, readSelection, toggleLap, writeSelection } from "@/lib/simracing/analysis-selection";

const none = { trackId: "t", refLapId: null, lapIds: [] };

describe("the laps being compared", () => {
  it("survives the address, and keeps what else is in it", () => {
    const selection = { trackId: "t", refLapId: "b", lapIds: ["a", "b"] };
    const query = writeSelection("x=1", selection);
    expect(query).toContain("x=1");
    expect(readSelection(new URLSearchParams(query))).toEqual(selection);
    expect(writeSelection(query, none)).toBe("x=1&track=t");
  });

  it("opens on the track driven last, with the two quickest laps that can be drawn", () => {
    const track = (id: string, lastDrivenAt: string, lapCount = 3) => ({ profile: { id }, lastDrivenAt, lapCount });
    expect(lastTrack([track("old", "2026-01-01"), track("new", "2026-02-01"), track("empty", "2026-03-01", 0)])).toBe("new");
    expect(lastTrack([])).toBeNull();
    const lap = (lapId: string, lapTimeMs: number | null, more = {}) => ({ lapId, lapTimeMs, isMine: true, isValid: true, hasTelemetry: true, ...more });
    const laps = [lap("c", 93_000), lap("cut", 80_000, { isValid: false }), lap("a", 91_000), lap("theirs", 85_000, { isMine: false }), lap("b", 92_000), lap("raw", 84_000, { hasTelemetry: false })];
    expect(firstPair(laps)).toEqual({ refLapId: "a", lapIds: ["a", "b"] });
    expect(firstPair(laps.slice(0, 2))).toBeNull();
  });

  it("asks for the reference first", () => {
    expect(orderedLapIds({ trackId: "t", refLapId: "b", lapIds: ["a", "b", "c"] })).toEqual(["b", "a", "c"]);
  });

  it("makes the first lap the reference and hands it on when that lap leaves", () => {
    const one = toggleLap(none, "a", 2)!;
    expect(one).toMatchObject({ refLapId: "a", lapIds: ["a"] });
    const two = toggleLap(one, "b", 2)!;
    expect(toggleLap(two, "a", 2)).toMatchObject({ refLapId: "b", lapIds: ["b"] });
  });

  it("refuses one more than the plan allows", () => {
    const full = { trackId: "t", refLapId: "a", lapIds: ["a", "b"] };
    expect(toggleLap(full, "c", 2)).toBeNull();
    expect(makeReference(full, "c", 2)).toBeNull();
    expect(makeReference(full, "b", 2)).toMatchObject({ refLapId: "b", lapIds: ["a", "b"] });
  });
});
