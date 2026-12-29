import { describe, expect, it } from "vitest";

import { againstMine, inBoards } from "@/lib/simracing/bests";
import type { PersonalBest } from "@/lib/simracing/leaderboards";

const best = (lapId: string, trackSlug: string, lapTimeMs: number, more: Partial<PersonalBest> = {}): PersonalBest => ({
  source: "acc",
  trackSlug,
  trackName: trackSlug,
  carSlug: "acc:audi_r8",
  carName: "Audi R8",
  lapId,
  lapTimeMs,
  rank: 1,
  total: 9,
  ...more,
});

describe("another driver's bests next to yours", () => {
  it("compares only the same track in the same car and sim", () => {
    const theirs = [best("a", "spa", 138_000), best("b", "monza", 108_000), best("c", "imola", 100_000)];
    const mine = [best("x", "spa", 138_500), best("y", "monza", 107_000, { carSlug: "acc:bmw_m4" }), best("z", "imola", 99_000, { source: "iracing" })];
    expect([...againstMine(theirs, mine)]).toEqual([["a", 0.5]]);
  });
});

describe("how many boards", () => {
  it.each([
    [[4], "On 1 board."],
    [[1], "On 1 board, in the top three of it."],
    [[1, 2, 9], "On 3 boards, in the top three of 2."],
    [[1, 3], "On 2 boards, in the top three of all of them."],
    // A rank of 0 is a board that couldn't be worked out.
    [[0, 7], "On 2 boards."],
  ])("ranks %j", (ranks, text) => {
    expect(inBoards(ranks.map((rank, i) => best(String(i), `t${i}`, 1, { rank })))).toBe(text);
  });
});
