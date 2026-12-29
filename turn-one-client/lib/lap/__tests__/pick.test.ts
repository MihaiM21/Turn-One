import { describe, expect, it } from "vitest";

import { lapRows, pickLaps } from "@/lib/lap/pick";
import type { SimLap } from "@/lib/simracing/api";

const lap = (lapNumber: number, lapTimeMs: number | null, more: Partial<SimLap> = {}) =>
  ({ lapNumber, lapTimeMs, isValid: true, sector1Ms: 1, sector2Ms: 2, sector3Ms: null, ...more }) as SimLap;
const none = { lap: null, ref: null };

describe("which laps to open", () => {
  const laps = [lap(1, 126000, { isValid: false, kind: "OutLap" }), lap(2, 125000), lap(3, 124000), lap(4, 124500), lap(5, null)];

  it("is the last good lap against the best", () => expect(pickLaps(laps, none)).toEqual({ lap: 4, ref: 3 }));
  it("compares the best with the next best", () => expect(pickLaps(laps, { lap: 3, ref: null })).toEqual({ lap: 3, ref: 4 }));
  it("does what the address says", () => expect(pickLaps(laps, { lap: 2, ref: 4 })).toEqual({ lap: 2, ref: 4 }));
  it("doesn't mind laps that aren't there, or a lap against itself", () => {
    expect(pickLaps(laps, { lap: 99, ref: 98 })).toEqual({ lap: 4, ref: 3 });
    expect(pickLaps(laps, { lap: 4, ref: 4 })).toEqual({ lap: 4, ref: 3 });
  });
  it("never compares with an out lap by itself", () => {
    expect(pickLaps([laps[0], laps[1]], none)).toEqual({ lap: 2, ref: null });
    expect(pickLaps([lap(2, 125000, { isValid: false }), lap(3, 126000, { isValid: false })], none)).toEqual({ lap: 3, ref: 2 });
  });
  it("doesn't take what a restart left behind for a lap", () => {
    expect(pickLaps([lap(1, 125460, { isValid: false, kind: "OutLap" }), lap(2, 55)], none)).toEqual({ lap: 1, ref: null });
  });
  it("never compares with a piece of a lap, or a piece with a lap", () => {
    // The game was closed two seconds into lap 3, which still has the time the sim gave it.
    const cut = [lap(1, 132962), lap(2, 133102, { isValid: false }), lap(3, 131622, { isValid: false, kind: "Partial" })];
    expect(pickLaps(cut, none)).toEqual({ lap: 1, ref: 2 });
    expect(pickLaps(cut, { lap: 1, ref: 3 })).toEqual({ lap: 1, ref: 2 });
    expect(pickLaps(cut, { lap: 3, ref: 1 })).toEqual({ lap: 3, ref: null });
    expect(lapRows(cut, { lap: 1, ref: 2 }).map((r) => [r.isPiece, r.note])).toEqual([
      [false, undefined],
      [false, "Not valid"],
      [true, "Part of a lap"],
    ]);
  });
  it("is nothing without laps, and the only one when there is one", () => {
    expect(pickLaps([], none)).toBeNull();
    expect(pickLaps([lap(5, null)], none)).toEqual({ lap: 5, ref: null });
  });
});

it("tells apart the best lap, the one on screen and the one beside it", () => {
  const rows = lapRows([lap(3, 124000), lap(1, 126000, { kind: "OutLap" }), lap(2, 0, { isValid: false })], { lap: 2, ref: 3 });
  expect(rows.map((r) => [r.number, r.isBest, r.isShown, r.isRef, r.timeMs, r.note])).toEqual([
    [1, false, false, false, 126000, "Out lap"],
    [2, false, true, false, null, "Not valid"],
    [3, true, false, true, 124000, undefined],
  ]);
});
