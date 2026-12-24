import { describe, expect, it } from "vitest";

import { inShort, isAfterGap, leadOver, mergeEntries, pagesFor, sectorGaps, whereItIs } from "@/lib/simracing/board-rows";
import type { BoardEntry } from "@/lib/simracing/leaderboards";

const entry = (rank: number, more: Partial<BoardEntry> = {}): BoardEntry => ({
  rank,
  driver: `driver ${rank}`,
  avatarUrl: null,
  isViewer: false,
  lapId: `lap ${rank}`,
  lapTimeMs: 120_000 + rank * 100,
  sectorsMs: [40_000, 40_000, 40_000 + rank * 100],
  gapMs: rank * 100,
  setAt: "",
  ...more,
});
const board = Array.from({ length: 40 }, (_, i) => entry(i + 1, { isViewer: i === 13 }));

describe("the rows of a board", () => {
  it("asks for the page you are on as well", () => {
    expect([pagesFor(null), pagesFor(entry(50)), pagesFor(entry(51)), pagesFor(entry(240))]).toEqual([[1], [1], [1, 2], [1, 5]]);
  });

  it("puts pages together without doubles, and you among them when you are hidden", () => {
    expect(mergeEntries([board.slice(0, 3), board.slice(2, 5)], null).map((e) => e.rank)).toEqual([1, 2, 3, 4, 5]);
    const me = entry(2, { isViewer: true, lapId: "mine" });
    expect(mergeEntries([board.slice(0, 3)], me).map((e) => e.lapId)).toEqual(["lap 1", "lap 2", "mine", "lap 3"]);
  });

  it("keeps the podium and the drivers around you", () => {
    const rows = inShort(board);
    expect(rows.map((e) => e.rank)).toEqual([1, 2, 3, 12, 13, 14, 15, 16]);
    expect(rows.map((e, i) => isAfterGap(e, rows[i - 1]))).toEqual([false, false, false, true, false, false, false, false]);
    expect(inShort(board.filter((e) => !e.isViewer))).toHaveLength(10);
  });
});

describe("you and the driver ahead", () => {
  it("finds the sector", () => {
    const gaps = sectorGaps(entry(14, { sectorsMs: [40_000, 40_068, 40_283] }), entry(13, { sectorsMs: [40_040, 40_000, 40_000] }));
    expect(gaps.map((g) => g!.toFixed(3))).toEqual(["-0.040", "0.068", "0.283"]);
    expect(whereItIs(gaps)).toBe("Most of it is in sector 3.");
    expect(whereItIs([0.1, 0.1, 0.1])).toBe("It is spread over the lap.");
    expect(whereItIs([null, 0.2, 0.1])).toBe("");
    expect(whereItIs([-0.1, -0.1, 0])).toBe("");
  });

  it("knows the lead", () => {
    const me = entry(1, { isViewer: true });
    expect(leadOver({ entries: [me, entry(2)], me })).toBeCloseTo(0.1);
    expect(leadOver({ entries: [me], me })).toBeNull();
    expect(leadOver({ entries: board, me: board[13] })).toBeNull();
  });
});
