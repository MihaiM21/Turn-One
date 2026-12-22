import type { SimLap, SimSession } from "@/lib/simracing/api";

interface Picked {
  lap: number;
  ref: number | null;
}

/** A lap in the app's tool, in a corner when `at` says so. */
export function lapHref(sessionId: string, picked?: Picked | null, at?: number): string {
  if (!picked) return `/simracing/sessions/${sessionId}`;
  const search = new URLSearchParams({ lap: String(picked.lap) });
  if (picked.ref !== null) search.set("ref", String(picked.ref));
  if (at !== undefined) search.set("at", String(at));
  return `/simracing/sessions/${sessionId}?${search}`;
}

/** The same two laps on the page that compares across sessions. */
export function analysisHref(session: SimSession, laps: SimLap[], picked: Picked | null): string {
  const idOf = (n: number | null | undefined) => laps.find((l) => l.lapNumber === n)?.id;
  const [lap, ref] = [idOf(picked?.lap), idOf(picked?.ref)];
  const search = new URLSearchParams({ track: session.trackProfileId ?? "" });
  if (ref ?? lap) search.set("ref", (ref ?? lap)!);
  if (lap) search.set("laps", [lap, ref].filter(Boolean).join(","));
  return `/simracing/analysis?${search}`;
}
