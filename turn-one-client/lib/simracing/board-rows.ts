import type { Board, BoardEntry } from "@/lib/simracing/leaderboards";

/** Rows of a page the server hands out. */
export const BOARD_PAGE = 50;

/** The pages to ask for: the first, and the one you are on. */
export const pagesFor = (me: Pick<BoardEntry, "rank"> | null): number[] => {
  const mine = me ? Math.ceil(me.rank / BOARD_PAGE) : 1;
  return mine > 1 ? [1, mine] : [1];
};

/** Every entry once, in order. Somebody hidden isn't on the board but sees where they would be. */
export function mergeEntries(lists: BoardEntry[][], me: BoardEntry | null): BoardEntry[] {
  const byLap = new Map(lists.flat().map((e) => [e.lapId, e]));
  if (me && ![...byLap.values()].some((e) => e.isViewer)) byLap.set(me.lapId, me);
  return [...byLap.values()].sort((a, b) => a.rank - b.rank || Number(a.isViewer) - Number(b.isViewer));
}

/** The podium and the drivers around you, for somebody who only wants to know where they stand. */
export function inShort(entries: BoardEntry[], around = 2): BoardEntry[] {
  const at = entries.findIndex((e) => e.isViewer);
  return entries.filter((e, i) => i < (at < 0 ? 10 : 3) || Math.abs(i - at) <= around);
}

/** True where drivers are left out in front of this one. */
export const isAfterGap = (entry: BoardEntry, before: BoardEntry | undefined): boolean => !!before && entry.rank > before.rank + 1;

/** You against the driver ahead, sector by sector, seconds; positive where you lose. Null when a sector is missing. */
export function sectorGaps(me: BoardEntry, ahead: BoardEntry): (number | null)[] {
  return me.sectorsMs.map((ms, i) => {
    const theirs = ahead.sectorsMs[i];
    return ms && theirs ? (ms - theirs) / 1000 : null;
  });
}

/** Where to look for the time to the driver ahead, in a sentence. */
export function whereItIs(gaps: (number | null)[]): string {
  const lost = gaps.map((g, i) => ({ sector: i + 1, g: g ?? 0 })).filter((s) => s.g > 0);
  if (!lost.length || gaps.some((g) => g === null)) return "";
  const worst = lost.reduce((a, b) => (b.g > a.g ? b : a));
  const all = lost.reduce((sum, s) => sum + s.g, 0);
  return worst.g / all > 0.5 ? `Most of it is in sector ${worst.sector}.` : "It is spread over the lap.";
}

/** How the lead looks from the front, seconds; null for a board of one. */
export const leadOver = (board: Pick<Board, "entries" | "me">): number | null => {
  const second = board.entries.find((e) => !e.isViewer && e.rank > 1);
  return board.me?.rank === 1 && second ? (second.lapTimeMs - board.me.lapTimeMs) / 1000 : null;
};
