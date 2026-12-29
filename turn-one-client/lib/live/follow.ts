import { metresAt, valueAt, type DrivenLap } from "@/lib/lap/lap";
import type { LapView } from "@/lib/lap/view";

/** One moment from the sim, whichever sim it is. Null for what it doesn't send. */
export interface Moment {
  lap: number;
  /** Seconds into the lap. */
  timeS: number;
  /** Metres from the line, as the sim says it. */
  distanceM: number | null;
  /** 0, 1, 2… */
  sector: number | null;
  speed: number;
  gear: number;
  rpm: number | null;
  /** % */
  throttle: number;
  brake: number;
  lateralG: number | null;
  longitudinalG: number | null;
  isInPit: boolean;
  isValid: boolean | null;
  fuel: number | null;
  tc: number | null;
  abs: number | null;
  brakeBias: number | null;
  /** Front left, front right, rear left, rear right. */
  tyreTemp: Four | null;
  tyrePressure: Four | null;
  tyreWear: Four | null;
  brakeTemp: Four | null;
}

export type Four = readonly [number, number, number, number];

/** As much of a lap as it takes to measure against it: when it was where. */
export interface Measure {
  view: Pick<DrivenLap, "n" | "stepM" | "lengthM" | "time">;
}

/** The lap you are measured against. */
export interface Reference extends Measure {
  /** "Your best, 2:05.612" */
  name: string;
  view: LapView;
  sectorsMs: number[];
  timeMs: number;
}

export interface Trail {
  /** Seconds on the clock of the page, not of the lap. */
  atS: number;
  speed: number;
  throttle: number;
  brake: number;
  lateralG: number;
  longitudinalG: number;
}

export interface Live {
  now: Moment | null;
  /** Where you are on the reference lap, metres; null while that can't be known. */
  atM: number | null;
  /** Seconds behind the reference; negative when you are ahead of it. */
  gapS: number | null;
  /** 1 while losing time, −1 while gaining. */
  trend: -1 | 0 | 1;
  /** Seconds each finished sector of this lap took. Null for one that wasn't seen from its start. */
  sectorsS: (number | null)[];
  lastLap: { number: number; timeS: number } | null;
  /** The last seconds, oldest first. */
  trail: Trail[];
}

interface Memory extends Live {
  /** The lap was seen from the line. */
  isWhole: boolean;
  /** Metres worked out from speed, for a sim that doesn't say. */
  drivenM: number;
  /** What those come to over a whole lap, next to the real length. */
  stretch: number;
  sectorStartS: number | null;
  /** Gaps of the last moments, to tell which way it goes. */
  gaps: { timeS: number; gapS: number }[];
  /** The sim counts distance: seen moving. */
  hasDistance: boolean;
}

export const TRAIL_S = 12;
/** A lap that starts within this many seconds was seen from the line. */
const FROM_LINE_S = 1.5;
/** How far back to look for which way the gap goes, seconds, and how much counts. */
const TREND_S = 1.5;
const TREND_GAP_S = 0.03;

export const nobody: Memory = {
  now: null,
  atM: null,
  gapS: null,
  trend: 0,
  sectorsS: [],
  lastLap: null,
  trail: [],
  isWhole: false,
  drivenM: 0,
  stretch: 1,
  sectorStartS: null,
  gaps: [],
  hasDistance: false,
};

/**
 * The next moment of a drive. Works out where you are on the reference lap and how far behind it; for a sim
 * that doesn't send distances, from speed, once it has seen you cross the line.
 */
export function follow(before: Memory, now: Moment, atS: number, reference: Measure | null): Memory {
  const isNewLap = before.now === null || now.lap !== before.now.lap || now.timeS < before.now.timeS - 1;
  const trail = [
    ...before.trail.filter((t) => t.atS >= atS - TRAIL_S - 0.5),
    { atS, speed: now.speed, throttle: now.throttle, brake: now.brake, lateralG: now.lateralG ?? 0, longitudinalG: now.longitudinalG ?? 0 },
  ];

  const elapsed = isNewLap ? now.timeS : now.timeS - before.now!.timeS;
  const step = (now.speed / 3.6) * Math.max(0, Math.min(elapsed, isNewLap ? FROM_LINE_S : 1));
  const drivenM = isNewLap ? step : before.drivenM + step;
  const isWhole = isNewLap ? now.timeS <= FROM_LINE_S : before.isWhole;
  const lengthM = reference?.view.lengthM ?? null;
  const wasWhole = isNewLap && before.isWhole && before.now !== null && now.lap === before.now.lap + 1;
  const stretch = wasWhole && lengthM && Math.abs(before.drivenM / lengthM - 1) < 0.05 ? lengthM / before.drivenM : before.stretch;
  const hasDistance = before.hasDistance || (now.distanceM !== null && now.distanceM > 1 && now.speed > 5);

  const measured = hasDistance ? now.distanceM : isWhole ? drivenM * stretch : null;
  const atM = measured === null ? null : lengthM ? Math.max(0, Math.min(lengthM, measured)) : Math.max(0, measured);
  const gapS = reference && atM !== null && !now.isInPit ? now.timeS - valueAt(reference.view, reference.view.time, atM) : null;

  const kept = isNewLap ? [] : before.gaps.filter((g) => g.timeS >= now.timeS - TREND_S - 0.5);
  const gaps = gapS === null ? kept : [...kept, { timeS: now.timeS, gapS }];
  const then = gaps.find((g) => g.timeS >= now.timeS - TREND_S);
  const change = gapS === null || !then ? 0 : gapS - then.gapS;

  const isNextSector = !isNewLap && now.sector !== null && before.now!.sector !== null && now.sector === before.now!.sector + 1;
  let { sectorsS, sectorStartS } = before;
  if (isNewLap) {
    sectorsS = [];
    sectorStartS = isWhole ? 0 : null;
  } else if (isNextSector) {
    sectorsS = [...sectorsS];
    sectorsS[before.now!.sector!] = sectorStartS === null ? null : now.timeS - sectorStartS;
    sectorStartS = now.timeS;
  }

  return {
    now,
    atM,
    gapS,
    trend: change > TREND_GAP_S ? 1 : change < -TREND_GAP_S ? -1 : 0,
    sectorsS,
    lastLap: wasWhole ? { number: before.now!.lap, timeS: before.now!.timeS } : before.lastLap,
    trail,
    isWhole,
    drivenM,
    stretch,
    sectorStartS,
    gaps,
    hasDistance,
  };
}

/** Where the reference was at this moment of its lap, metres. */
export const ghostAt = (reference: Reference, timeS: number): number => metresAt(reference.view, timeS);

const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Four corners of the car, sent as a list, by name, or spread over four fields. */
function four(tick: Record<string, unknown>, key: string): Four | null {
  const value = tick[key];
  const corners = ["fl", "fr", "rl", "rr"];
  const list = Array.isArray(value)
    ? value
    : typeof value === "object" && value !== null
      ? corners.map((c) => (value as Record<string, unknown>)[c])
      : corners.map((c) => tick[`${key}_${c}`]);
  const figures = list.slice(0, 4).map(number);
  if (figures.length < 4 || figures.some((f) => f === null)) return null;
  // All zero is a sim that has the field and nothing to put in it.
  return figures.some((f) => f !== 0) ? (figures as unknown as Four) : null;
}

/** A protocol-v2 `tick` as the page reads it. Null when it isn't one. */
export function readTick(raw: unknown): Moment | null {
  if (typeof raw !== "object" || raw === null) return null;
  const tick = raw as Record<string, unknown>;
  const [lap, speed] = [number(tick.lap), number(tick.speed)];
  if (lap === null || speed === null) return null;
  return {
    lap,
    speed,
    timeS: (number(tick.lapTimeMs) ?? 0) / 1000,
    distanceM: number(tick.lapDistM),
    sector: number(tick.sector),
    gear: number(tick.gear) ?? 0,
    rpm: number(tick.rpm),
    throttle: (number(tick.throttle) ?? 0) * 100,
    brake: (number(tick.brake) ?? 0) * 100,
    lateralG: number(tick.gLat),
    longitudinalG: number(tick.gLong),
    isInPit: (number(tick.pit) ?? 0) > 0,
    isValid: typeof tick.valid === "boolean" ? tick.valid : null,
    fuel: number(tick.fuel),
    tc: number(tick.tc),
    abs: number(tick.abs),
    brakeBias: number(tick.brakeBias),
    tyreTemp: four(tick, "tyreTemp"),
    tyrePressure: four(tick, "tyrePress"),
    tyreWear: four(tick, "tyreWear"),
    brakeTemp: four(tick, "brakeTemp"),
  };
}
