import { BRAKING, FULL_THROTTLE, measureCorners, type Corner, type CornerSpan } from "./corners";
import { driveLap, metresAt, type DrivenLap } from "./lap";
import type { Recording } from "./recording";

export interface LapRow {
  number: number;
  /** Null for a lap that wasn't timed, such as the one out of the pits. */
  timeMs: number | null;
  sectorsMs: (number | null)[];
  /** The quickest valid one. */
  isBest: boolean;
  /** The one on screen, and the one it is compared with. */
  isShown: boolean;
  isRef: boolean;
  isValid: boolean;
  /** Such as "Out lap", for one that was never meant to be quick. */
  note?: string;
  /** Not all of it was recorded, so it can be read but not compared. */
  isPiece?: boolean;
}

/** What a sim can leave out of a lap. */
export type LapPart = "track" | "throttle" | "brake" | "gear" | "forces";

export interface BrakingZone {
  fromM: number;
  lengthM: number;
  fromSpeed: number;
  toSpeed: number;
  /** % */
  peakBrake: number;
  peakG: number;
}

/** Seconds spent doing each thing with the pedals. */
export interface PedalUse {
  full: number;
  part: number;
  coast: number;
  brake: number;
}

/** One lap against another, with everything the panels show. Where it came from doesn't matter to them. */
export interface LapView extends DrivenLap {
  number: number;
  /** Null when there is nothing to compare it with. */
  refNumber: number | null;
  /** "your best lap" or "lap 3", for sentences. */
  refName: string;
  isRefBest: boolean;
  /** Why it stands alone, when a lap to compare it with was picked. */
  whyAlone?: string;
  /** What the sim didn't send. */
  lacks: readonly LapPart[];
  /** The sim it was driven in, for people. */
  sim: string;
  /** Distance of the last sample. */
  endM: number;
  /** Seconds behind the reference at the line. */
  gapS: number;
  corners: Corner[];
  /** Where sectors 2 and 3 begin. */
  sectorsM: number[];
  laps: LapRow[];
  zones: BrakingZone[];
  pedals: PedalUse;
  /** Seconds in each gear. */
  gears: { gear: number; seconds: number }[];
}

/** What a recording doesn't know about itself. */
export interface LapStory {
  laps?: LapRow[];
  refName?: string;
  isRefBest?: boolean;
  whyAlone?: string;
  lacks?: readonly LapPart[];
}

function brakingZones(lap: DrivenLap): BrakingZone[] {
  const zones: BrakingZone[] = [];
  let start = -1;
  for (let i = 0; i < lap.n; i++) {
    const braking = lap.brake[i] >= BRAKING;
    if (braking && start < 0) start = i;
    if ((!braking || i === lap.n - 1) && start >= 0) {
      if (i - start > 1) {
        zones.push({
          fromM: start * lap.stepM,
          lengthM: (i - start) * lap.stepM,
          fromSpeed: Math.round(lap.speed[start]),
          toSpeed: Math.round(lap.speed[i]),
          peakBrake: Math.round(Math.max(...lap.brake.slice(start, i))),
          peakG: -Math.min(...lap.longitudinalG.slice(start, i + 1)),
        });
      }
      start = -1;
    }
  }
  return zones;
}

export function viewLap(recording: Recording, spans: CornerSpan[], story: LapStory = {}): LapView {
  const lap = driveLap(recording);
  const pedals: PedalUse = { full: 0, part: 0, coast: 0, brake: 0 };
  const gears = new Map<number, number>();
  for (let i = 1; i < lap.n; i++) {
    const seconds = lap.time[i] - lap.time[i - 1];
    gears.set(lap.gear[i], (gears.get(lap.gear[i]) ?? 0) + seconds);
    const use =
      lap.brake[i] >= BRAKING ? "brake" : lap.throttle[i] >= FULL_THROTTLE ? "full" : lap.throttle[i] < BRAKING ? "coast" : "part";
    pedals[use] += seconds;
  }

  const sectorsM: number[] = [];
  let elapsed = 0;
  for (const ms of recording.lap.sectorsMs.slice(0, -1)) sectorsM.push(metresAt(lap, (elapsed += ms / 1000)));

  return {
    ...lap,
    number: recording.lap.number,
    refNumber: recording.ref?.number ?? null,
    refName: story.refName ?? "your best lap",
    isRefBest: story.isRefBest ?? true,
    whyAlone: recording.ref ? undefined : story.whyAlone,
    lacks: story.lacks ?? [],
    sim: recording.sim,
    endM: (lap.n - 1) * lap.stepM,
    gapS: recording.ref ? (recording.lap.timeMs - recording.ref.timeMs) / 1000 : 0,
    corners: measureCorners(lap, spans),
    sectorsM,
    laps: story.laps ?? [
      { ...recording.lap, isBest: !recording.ref, isShown: true, isRef: false, isValid: true },
      ...(recording.ref ? [{ ...recording.ref, isBest: true, isShown: false, isRef: true, isValid: true }] : []),
    ],
    zones: brakingZones(lap),
    pedals,
    gears: [...gears].sort((a, b) => a[0] - b[0]).map(([gear, seconds]) => ({ gear, seconds })),
  };
}
