import type { SimLap, SimSession } from "@/lib/simracing/api";
import type { TrackLapListItemDto } from "@/lib/simracing/protocol";

export interface Candidate {
  /** Asks for its telemetry. */
  lapId: string;
  number: number;
  timeMs: number;
  isValid: boolean;
  isSameCar: boolean;
}

/** An out lap or a lap into the pits isn't one to measure against. */
const isFlying = (kind: string | undefined) => !kind || kind === "Flying";

export const fromSession = (laps: SimLap[]): Candidate[] =>
  laps
    .filter((l) => l.lapTimeMs && l.hasTelemetry !== false && isFlying(l.kind))
    .map((l) => ({ lapId: l.id, number: l.lapNumber, timeMs: l.lapTimeMs!, isValid: l.isValid, isSameCar: true }));

export const fromTrack = (laps: TrackLapListItemDto[], car: string): Candidate[] =>
  laps
    .filter((l) => l.isMine && l.lapTimeMs && l.hasTelemetry && isFlying(l.kind))
    .map((l) => ({ lapId: l.lapId, number: l.lapNumber, timeMs: l.lapTimeMs!, isValid: l.isValid, isSameCar: l.car === car }));

/** Laps to measure yourself against, the best choice first: your quickest valid one in this car, then the nearest things to it. */
export function rankReferences(candidates: Candidate[]): Candidate[] {
  const rank = (c: Candidate) => (c.isSameCar ? 0 : 2) + (c.isValid ? 0 : 1);
  return [...candidates].sort((a, b) => rank(a) - rank(b) || a.timeMs - b.timeMs);
}

/** A lap that Turn One Link only saw the end of has a full time and hardly any road. */
export const isWholeLap = (lengthM: number, trackLengthM: number | null | undefined): boolean => lengthM > 500 && (!trackLengthM || Math.abs(lengthM / trackLengthM - 1) < 0.05);

/** "your best, 2:05.612", with what is different about it. */
export function nameReference(c: Candidate, time: string): string {
  if (!c.isSameCar) return `your best in another car, ${time}`;
  return c.isValid ? `your best, ${time}` : `your quickest lap, ${time}`;
}

const plain = (name: string | null | undefined) => (name ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The same sim, track and car, however each of them was written down. */
export const isSameDrive = (a: Pick<SimSession, "source" | "track" | "carModel">, b: Pick<SimSession, "source" | "track" | "carModel">): boolean =>
  a.source === b.source && plain(a.track) === plain(b.track) && plain(a.carModel) === plain(b.carModel);
