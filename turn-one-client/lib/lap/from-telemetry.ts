import type { LapCornerDto, LapTelemetryDto } from "@/lib/simracing/protocol";

import type { CornerSpan } from "./corners";
import type { Recording } from "./recording";
import { viewLap, type LapPart, type LapRow, type LapView } from "./view";

/** The grid the panels are made for, metres. Ask the server for laps on it. */
export const GRID_M = 10;

/** Laps of the same track can differ this much in length. More, and one of them isn't a full lap. */
const SAME_LENGTH = 0.03;
/** A slow corner is paid for on the way out: this far after it still counts as its own, metres. */
const WAY_OUT_M = 300;
/** A line worked out from headings that ends further than this share of the lap from its start is no use. */
const MISS_AT_MOST = 0.3;

interface Known {
  number: number;
  timeMs: number | null;
}

export interface SessionLap extends Known {
  telemetry: LapTelemetryDto;
}

interface SessionLapOptions {
  track: string;
  car: string | null;
  sim: string;
  recordedAt: string;
  laps: LapRow[];
  refName: string;
  isRefBest: boolean;
  /** Why there is no other lap, when one was picked. */
  whyAlone?: string;
}

/** Why two laps don't stand side by side. */
function whyApart(lap: SessionLap, ref: SessionLap): string {
  return isComparable(lap.telemetry, ref.telemetry)
    ? `Lap ${ref.number} has nothing to compare it with.`
    : `Lap ${lap.number} and lap ${ref.number} aren’t the same length, so they can’t be compared.`;
}

/** A channel on the grid with its gaps filled from the point before; null when the sim didn't send it. */
export function readChannel({ channels, sampleCount }: LapTelemetryDto, key: string, scale = 1): number[] | null {
  const values = channels[key];
  if (!values) return null;
  const first = values.find((v) => v != null);
  if (first == null || values.filter((v) => v == null).length > sampleCount / 2) return null;
  let last = first;
  return Array.from({ length: sampleCount }, (_, i) => (last = values[i] ?? last) * scale);
}

/** A channel of another lap at the same share of its length: both laps start and finish at the line. */
function resample(values: number[], count: number, ratio: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    // The other lap can end a few metres after its last sample: carry on the way it was going.
    const at = Math.min(values.length, i * ratio);
    const low = Math.min(values.length - 2, Math.floor(at));
    return values[low] + (values[low + 1] - values[low]) * (at - low);
  });
}

/** True when a growing heading goes with right-handers, where the forces are positive. */
function turnsAgainst(heading: number[], lateral: number[]): boolean {
  let together = 0;
  for (let i = 1; i < heading.length; i++) {
    // The short way round: a heading jumps from π to −π.
    const turn = Math.atan2(Math.sin(heading[i] - heading[i - 1]), Math.cos(heading[i] - heading[i - 1]));
    together += turn * lateral[i];
  }
  return together > 0;
}

/** Seconds since the line at every sample. The clock's first and last ticks fall beside the line, so it is stretched to the lap time. */
function clock(lap: SessionLap): number[] | null {
  const raw = readChannel(lap.telemetry, "timeMs", 0.001) ?? readChannel(lap.telemetry, "lapTimeMs", 0.001);
  if (!raw || raw.length < 2) return null;
  const n = raw.length;
  for (let i = 1; i < n; i++) raw[i] = Math.max(raw[i], raw[i - 1]);
  const { stepM, lapLengthM } = lap.telemetry;
  const pace = raw[n - 1] - raw[n - 2];
  const end = raw[n - 1] + (Math.max(0, lapLengthM - (n - 1) * stepM) / stepM) * pace;
  const drift = lap.timeMs ? lap.timeMs / 1000 - end : 0;
  // A clock that is far off isn't this lap's: leave it as it is rather than bend it.
  const fix = Math.abs(drift) < 2 ? drift : 0;
  return raw.map((t, i) => t - raw[0] * (1 - i / (n - 1)) + (fix * i) / (n - 1));
}

/**
 * The line the car drove, y down. From where the car was, or from where it pointed when the sim doesn't say:
 * iRacing only has positions in its own recordings, not while you drive.
 */
function outline(telemetry: LapTelemetryDto): { x: number[]; y: number[] } | null {
  const [x, y] = [readChannel(telemetry, "posX"), readChannel(telemetry, "posY")];
  // A sim that doesn't know sends the same point all the way round.
  if (x && y && Math.max(...x) - Math.min(...x) > 1) return { x, y: y.map((v) => -v) };

  const heading = readChannel(telemetry, "heading");
  if (!heading || Math.max(...heading) - Math.min(...heading) < 1) return null;
  const n = heading.length;
  const path = { x: [0], y: [0] };
  for (let i = 1; i < n; i++) {
    // As ACC counts it: from north, growing to the left.
    path.x.push(path.x[i - 1] - Math.sin(heading[i]) * telemetry.stepM);
    path.y.push(path.y[i - 1] - Math.cos(heading[i]) * telemetry.stepM);
  }
  // Small errors add up over a lap: spread them back so it ends where it began.
  const [missX, missY] = [path.x[n - 1], path.y[n - 1]];
  if (Math.hypot(missX, missY) > n * telemetry.stepM * MISS_AT_MOST) return null;
  // Not every sim turns the same way. The forces know which corners were right-handers.
  const lateral = readChannel(telemetry, "gLat");
  const mirror = lateral && turnsAgainst(heading, lateral) ? -1 : 1;
  return { x: path.x.map((v, i) => mirror * (v - (missX * i) / (n - 1))), y: path.y.map((v, i) => v - (missY * i) / (n - 1)) };
}

/**
 * The stretch each corner answers for: from where its braking begins, through the slowest point, to the next
 * corner or a good way down the straight after it.
 */
export function stretches(corners: LapCornerDto[], speed: number[], endM: number): CornerSpan[] {
  const real = corners.filter((c) => !c.isKink && c.exitM > c.entryM).sort((a, b) => a.apexM - b.apexM);
  const at = (metres: number) => Math.max(0, Math.min(speed.length - 1, Math.round(metres / GRID_M)));
  const starts = real.map((c, i) => {
    const start = Math.min(c.entryM, c.brakingPointM ?? c.entryM);
    return Math.max(i ? real[i - 1].apexM + GRID_M : 0, start);
  });
  // The track's own numbers, unless two corners of this lap were taken for the same one.
  const numbers = real.map((c) => c.refIndex);
  const isNumbered = numbers.every((n) => n != null) && new Set(numbers).size === numbers.length;
  return real.map((c, i) => {
    const [fromM, toM] = [starts[i], Math.min(starts[i + 1] ?? endM, Math.max(c.exitM, c.fullThrottleM ?? 0) + WAY_OUT_M, endM)];
    // Where this lap was slowest in it, which isn't exactly where the other one was. Clear of the next corner:
    // a car that is still slowing for that one would be slowest right where it begins.
    const [first, last] = [at(Math.max(fromM, c.entryM - 20)), at(Math.max(c.apexM, Math.min(toM - 20, c.exitM + 20)))];
    let slowest = Math.max(first, Math.min(last, at(c.apexM)));
    for (let k = first; k <= last; k++) if (speed[k] < speed[slowest]) slowest = k;
    const [from, to] = [at(fromM) * GRID_M, at(toM) * GRID_M];
    return {
      apexM: slowest * GRID_M,
      fromM: from,
      toM: to,
      turn: { fromM: first * GRID_M, toM: last * GRID_M },
      name: `T${isNumbered ? c.refIndex! + 1 : i + 1}`,
      place: c.name && !/^T\d+$/.test(c.name) ? c.name : undefined,
    };
  });
}

/** Whether two laps can stand next to each other: same track, both all the way round. */
export const isComparable = (a: LapTelemetryDto, b: LapTelemetryDto): boolean => Math.abs(a.lapLengthM / b.lapLengthM - 1) <= SAME_LENGTH;

/** A lap from the server as the panels want it. Null when it has too little in it to draw. */
export function viewSessionLap(lap: SessionLap, ref: SessionLap | null, options: SessionLapOptions): LapView | null {
  const { telemetry } = lap;
  const speed = readChannel(telemetry, "speed");
  const n = telemetry.sampleCount;
  if (!speed || n < 30) return null;

  const time = clock(lap) ?? undefined;
  const lacks: LapPart[] = [];
  const orZero = (part: LapPart, values: number[] | null) => {
    if (!values) lacks.push(part);
    return values ?? Array<number>(n).fill(0);
  };

  const map = outline(telemetry);
  if (!map) lacks.push("track");
  const [lateral, longitudinal] = [readChannel(telemetry, "gLat"), readChannel(telemetry, "gLong")];
  // Without either, they can still be worked out from speed and the shape of the track.
  if (!map && !(lateral && longitudinal)) lacks.push("forces");

  let refSpeed: number[] | null = null;
  let deltaS: number[] | null = null;
  const other = ref && isComparable(telemetry, ref.telemetry) ? ref : null;
  if (other) {
    const ratio = other.telemetry.lapLengthM / telemetry.lapLengthM;
    const [theirSpeed, theirTime] = [readChannel(other.telemetry, "speed"), clock(other)];
    if (theirSpeed && theirTime && time) {
      refSpeed = resample(theirSpeed, n, ratio);
      const refTime = resample(theirTime, n, ratio);
      deltaS = time.map((t, i) => t - refTime[i]);
    }
  }
  const isCompared = other !== null && refSpeed !== null && deltaS !== null;

  const recording: Recording = {
    note: "",
    sim: options.sim,
    track: options.track,
    car: options.car,
    trackLengthM: telemetry.lapLengthM,
    recordedAt: options.recordedAt,
    stepM: telemetry.stepM,
    lap: { number: lap.number, timeMs: lap.timeMs ?? (time ? time[n - 1] * 1000 : 0), sectorsMs: wholeSectors(telemetry) },
    ref: isCompared ? { number: other.number, timeMs: other.timeMs ?? 0, sectorsMs: [] } : null,
    map: map ?? { x: Array<number>(n).fill(0), y: Array<number>(n).fill(0) },
    channels: {
      speed,
      throttle: orZero("throttle", readChannel(telemetry, "throttle", 100)),
      brake: orZero("brake", readChannel(telemetry, "brake", 100)),
      gear: orZero("gear", readChannel(telemetry, "gear")),
      refSpeed: refSpeed ?? speed,
      deltaS: deltaS ?? Array<number>(n).fill(0),
      time,
      lateralG: lateral && longitudinal ? lateral : undefined,
      longitudinalG: lateral && longitudinal ? longitudinal : undefined,
    },
  };
  // Each lap has the corners that were found in it. The one with more of them saw the track better.
  const found = [...(isCompared ? [other.telemetry.corners] : []), telemetry.corners];
  const corners = found.reduce((a, b) => (turns(b) > turns(a) ? b : a));
  return viewLap(recording, stretches(corners, speed, (n - 1) * telemetry.stepM), {
    laps: options.laps,
    refName: options.refName,
    isRefBest: options.isRefBest,
    whyAlone: ref ? whyApart(lap, ref) : options.whyAlone,
    lacks,
  });
}

const turns = (corners: LapCornerDto[]) => corners.filter((c) => !c.isKink).length;

/** Sector times, or none at all: half of them would put the lines in the wrong places. */
const wholeSectors = ({ summary }: LapTelemetryDto): number[] => {
  const sectors = summary.sectorsMs.filter((ms): ms is number => ms != null && ms > 0);
  return sectors.length === summary.sectorsMs.length ? sectors : [];
};
