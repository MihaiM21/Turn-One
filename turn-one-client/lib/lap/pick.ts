import type { SimLap } from "@/lib/simracing/api";
import { isPiece } from "@/lib/simracing/lap-choice";

import type { LapRow } from "./view";

/** No lap is this short: a sim that restarts can leave a few milliseconds behind, milliseconds. */
const SHORTEST_MS = 10_000;
const isTimed = (lap: SimLap) => (lap.lapTimeMs ?? 0) >= SHORTEST_MS;
const quicker = (a: SimLap, b: SimLap) => a.lapTimeMs! - b.lapTimeMs!;

/** The quickest valid lap of a session. */
export const bestLap = (laps: SimLap[]): SimLap | null => laps.filter((l) => l.isValid && isTimed(l)).sort(quicker)[0] ?? null;

/**
 * Which lap to open and what to compare it with, when the address doesn't say or names laps that aren't there.
 * The last good lap against the best one; the best one against the next best. A piece of a lap stands alone.
 */
export function pickLaps(laps: SimLap[], wanted: { lap: number | null; ref: number | null }): { lap: number; ref: number | null } | null {
  if (!laps.length) return null;
  const has = (n: number | null): n is number => n !== null && laps.some((l) => l.lapNumber === n);
  const best = bestLap(laps);
  const timed = laps.filter((l) => isTimed(l) && !isPiece(l));
  const newest = [...timed].sort((a, b) => b.lapNumber - a.lapNumber);

  const lap = has(wanted.lap)
    ? wanted.lap
    : ((newest.find((l) => l.isValid && l !== best) ?? best ?? newest[0] ?? laps[laps.length - 1]).lapNumber);
  const numbered = (n: number) => laps.find((l) => l.lapNumber === n)!;
  if (isPiece(numbered(lap))) return { lap, ref: null };
  if (has(wanted.ref) && wanted.ref !== lap && !isPiece(numbered(wanted.ref))) return { lap, ref: wanted.ref };

  const others = timed.filter((l) => l.lapNumber !== lap).sort(quicker);
  const ref = best && best.lapNumber !== lap ? best : (others.find((l) => l.isValid) ?? others.find((l) => l.kind !== "OutLap" && l.kind !== "InLap") ?? null);
  return { lap, ref: ref?.lapNumber ?? null };
}

const NOTES: Record<string, string> = { OutLap: "Out lap", InLap: "In lap", Partial: "Part of a lap", Aborted: "Part of a lap" };

/** The session's laps for the table. */
export function lapRows(laps: SimLap[], picked: { lap: number; ref: number | null }): LapRow[] {
  const best = bestLap(laps);
  return [...laps]
    .sort((a, b) => a.lapNumber - b.lapNumber)
    .map((l) => ({
      number: l.lapNumber,
      timeMs: isTimed(l) ? l.lapTimeMs : null,
      sectorsMs: l.sectorsMs?.length ? l.sectorsMs : [l.sector1Ms, l.sector2Ms, l.sector3Ms],
      isBest: l === best,
      isShown: l.lapNumber === picked.lap,
      isRef: l.lapNumber === picked.ref,
      isValid: l.isValid,
      isPiece: isPiece(l),
      note: NOTES[l.kind ?? ""] ?? (l.isValid ? undefined : "Not valid"),
    }));
}
