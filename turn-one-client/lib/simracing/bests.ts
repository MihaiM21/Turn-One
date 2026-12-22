import type { PersonalBest } from "./leaderboards";

const boardOf = (best: PersonalBest) => `${best.source} ${best.trackSlug} ${best.carSlug}`;

/** Your own time on each board of another driver, seconds behind them. Boards you haven't driven are left out. */
export function againstMine(theirs: PersonalBest[], mine: PersonalBest[]): Map<string, number> {
  const times = new Map(mine.map((b) => [boardOf(b), b.lapTimeMs]));
  return new Map(
    theirs.flatMap((b) => {
      const time = times.get(boardOf(b));
      return time === undefined ? [] : [[b.lapId, (time - b.lapTimeMs) / 1000] as const];
    }),
  );
}

/** "On 5 boards, in the top three of 2." */
export function inBoards(bests: PersonalBest[]): string {
  const podiums = bests.filter((b) => b.rank > 0 && b.rank <= 3).length;
  return `On ${bests.length} board${bests.length === 1 ? "" : "s"}${podiums ? `, in the top three of ${podiums === bests.length ? (podiums === 1 ? "it" : "all of them") : podiums}` : ""}.`;
}
