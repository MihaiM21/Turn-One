import { describe, expect, it } from "vitest";

import { boardFrom, overlayPath, rowsAround, speedFrom, type BoardRow, type OverlayBoard } from "@/lib/overlays";

const BOARD: OverlayBoard = { sim: "acc", track: "paul_ricard", car: "class:gt3", period: "month" };
const queryOf = (path: string) => new URLSearchParams(path.split("?")[1]);

describe("an overlay's address", () => {
  it("carries what OBS can't know, and nothing else", () => {
    expect(overlayPath("abc", "cockpit", { speed: "kmh", board: BOARD })).toBe("/overlay/abc/cockpit");
    expect(overlayPath("abc", "lap", { speed: "mph", board: BOARD })).toBe("/overlay/abc/lap");
    expect(speedFrom(queryOf(overlayPath("abc", "cockpit", { speed: "mph", board: null })))).toBe("mph");
    expect(boardFrom(queryOf(overlayPath("abc", "leaderboard", { speed: "kmh", board: BOARD })))).toEqual(BOARD);
  });

  it("still means something without them, or with nonsense in them", () => {
    expect(speedFrom(new URLSearchParams("speed=toString"))).toBe("kmh");
    expect(boardFrom(new URLSearchParams())).toBeNull();
    expect(boardFrom(new URLSearchParams("sim=rfactor&track=spa&car=x"))).toBeNull();
    expect(boardFrom(new URLSearchParams("sim=acc&track=spa&car=x&period=ever"))?.period).toBe("all");
  });
});

describe("the rows of a board", () => {
  const rows = (owner: number, count = 20): BoardRow[] => Array.from({ length: count }, (_, i) => ({ rank: i + 1, name: `d${i + 1}`, value: "", isOwner: i + 1 === owner }));
  const ranks = (list: BoardRow[]) => list.map((r) => r.rank);

  it.each([
    [0, [1, 2, 3, 4, 5]],
    [1, [1, 2, 3, 4, 5]],
    [5, [1, 2, 3, 4, 5]],
    [6, [4, 5, 6, 7, 8]],
    [14, [12, 13, 14, 15, 16]],
    [20, [16, 17, 18, 19, 20]],
  ])("with the owner at %i are %j", (owner, shown) => {
    expect(ranks(rowsAround(rows(owner), 5))).toEqual(shown);
  });

  it("are all of them when there are few", () => expect(ranks(rowsAround(rows(3, 3), 5))).toEqual([1, 2, 3]));
});
