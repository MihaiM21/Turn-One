import { simApiBase } from "@/lib/simracing/api";
import type { Board } from "@/lib/simracing/leaderboards";

/**
 * Boards worth showing on the public site, in order; the first one with laps wins.
 * Narrow rollout: widen by adding a row here.
 */
export const FEATURED_BOARDS: { source: string; track: string }[] = [
  { source: "acc", track: "spa" },
  { source: "acc", track: "paul_ricard" },
  { source: "acc", track: "monza" },
  { source: "f1_25", track: "spa" },
];

/** `next build` renders the home page too and gives up on it after a minute, so a server that hangs may not hold it. */
const TIMEOUT_MS = 5_000;

/** Null while every featured board is empty or the backend can't be reached: we never invent rows. */
export async function getFeaturedBoard(size = 5): Promise<{ board: Board; source: string } | null> {
  for (const { source, track } of FEATURED_BOARDS) {
    try {
      const res = await fetch(`${simApiBase()}/api/simracing/leaderboards?source=${source}&track=${track}&period=all&size=${size}`, {
        next: { revalidate: 300 },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) continue;
      const board = (await res.json()) as Board;
      if (board.entries?.length) return { board, source };
    } catch {
      return null;
    }
  }
  return null;
}
