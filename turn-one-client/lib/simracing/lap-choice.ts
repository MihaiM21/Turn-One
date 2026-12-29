import type { SimLap } from "@/lib/simracing/api";

/** Less than a lap was recorded: the game was closed, or the connection dropped. There is nothing to compare it with. */
export const isPiece = (lap: { kind?: string | null }) => lap.kind === "Partial" || lap.kind === "Aborted";

/** The quickest lap that counts. */
export function bestLap<L extends Pick<SimLap, "isValid" | "lapTimeMs">>(laps: L[]): L | null {
  let best: L | null = null;
  for (const lap of laps) {
    if (lap.isValid && (lap.lapTimeMs ?? 0) > 0 && (!best || lap.lapTimeMs! < best.lapTimeMs!)) best = lap;
  }
  return best;
}

/** What an old comparison link opens: the latest timed lap, valid if there is one, against the best. */
export function compareQuery(laps: Pick<SimLap, "isValid" | "lapTimeMs" | "lapNumber">[]): string {
  const best = bestLap(laps) ?? laps[0] ?? null;
  const timed = [...laps].reverse().filter((l) => l.lapNumber !== best?.lapNumber && (l.lapTimeMs ?? 0) > 0);
  const other = timed.find((l) => l.isValid) ?? timed[0] ?? best;
  const query = new URLSearchParams();
  if (other) query.set("lap", String(other.lapNumber));
  if (best) query.set("ref", String(best.lapNumber));
  return query.toString();
}
