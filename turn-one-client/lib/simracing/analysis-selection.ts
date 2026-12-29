/** Which laps the analysis page compares. It lives in the address, so a comparison can be sent as a link. */
export interface Selection {
  trackId: string | null;
  refLapId: string | null;
  lapIds: string[];
}

export const readSelection = (query: { get: (name: string) => string | null }): Selection => ({
  trackId: query.get("track"),
  refLapId: query.get("ref"),
  lapIds: query.get("laps")?.split(",").filter(Boolean) ?? [],
});

/** The query with this selection in it; whatever else was there stays. */
export function writeSelection(query: string, { trackId, refLapId, lapIds }: Selection): string {
  const next = new URLSearchParams(query);
  const set = (name: string, value: string | null) => (value ? next.set(name, value) : next.delete(name));
  set("track", trackId);
  set("ref", refLapId);
  set("laps", lapIds.join(",") || null);
  return next.toString();
}

/** The reference leads: the server answers in the order asked, and measures corners against the first. */
export const orderedLapIds = ({ refLapId, lapIds }: Selection): string[] => (refLapId ? [refLapId, ...lapIds.filter((id) => id !== refLapId)] : lapIds);

/** Where somebody starts who came without a link: the track they drove last. */
export const lastTrack = (tracks: { profile: { id: string }; lapCount: number; lastDrivenAt: string }[]): string | null =>
  tracks.filter((t) => t.lapCount > 0).reduce<(typeof tracks)[number] | null>((a, b) => (a && Date.parse(a.lastDrivenAt) >= Date.parse(b.lastDrivenAt) ? a : b), null)?.profile.id ?? null;

/** The two quickest laps that can be drawn, the quickest one as the reference. Nothing when there aren't two. */
export function firstPair(laps: { lapId: string; lapTimeMs: number | null; isMine: boolean; isValid: boolean; hasTelemetry: boolean }[]): Pick<Selection, "refLapId" | "lapIds"> | null {
  const [best, next] = laps.filter((l) => l.isMine && l.isValid && l.hasTelemetry && l.lapTimeMs).sort((a, b) => a.lapTimeMs! - b.lapTimeMs!);
  return next ? { refLapId: best.lapId, lapIds: [best.lapId, next.lapId] } : null;
}

/** Takes a lap out, or puts it in. Null when there is no room for one more. */
export function toggleLap(selection: Selection, lapId: string, max: number): Selection | null {
  const { refLapId, lapIds } = selection;
  if (lapIds.includes(lapId)) {
    const left = lapIds.filter((id) => id !== lapId);
    return { ...selection, lapIds: left, refLapId: refLapId === lapId ? (left[0] ?? null) : refLapId };
  }
  if (lapIds.length >= max) return null;
  return { ...selection, lapIds: [...lapIds, lapId], refLapId: refLapId ?? lapId };
}

export function makeReference(selection: Selection, lapId: string, max: number): Selection | null {
  if (selection.lapIds.includes(lapId)) return { ...selection, refLapId: lapId };
  if (selection.lapIds.length >= max) return null;
  return { ...selection, refLapId: lapId, lapIds: [...selection.lapIds, lapId] };
}
