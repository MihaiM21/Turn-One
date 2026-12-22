import { BRAKING, FULL_THROTTLE, measureCorners, type Corner, type CornerSpan } from "./corners";
import { driveLap, metresAt, type DrivenLap } from "./lap";
import type { Recording } from "./recording";

export interface LapRow {
  number: number;
  /** Null for a lap that wasn't timed, such as the one out of the pits. */
  timeMs: number | null;
  sectorsMs: number[];
  /** The one the others are compared with. */
  isBest: boolean;
  isShown: boolean;
}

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
  refNumber: number;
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
          fromSpeed: lap.speed[start],
          toSpeed: lap.speed[i],
          peakBrake: Math.max(...lap.brake.slice(start, i)),
          peakG: -Math.min(...lap.longitudinalG.slice(start, i + 1)),
        });
      }
      start = -1;
    }
  }
  return zones;
}

export function viewLap(recording: Recording, spans: CornerSpan[]): LapView {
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
    refNumber: recording.ref.number,
    endM: (lap.n - 1) * lap.stepM,
    gapS: (recording.lap.timeMs - recording.ref.timeMs) / 1000,
    corners: measureCorners(lap, spans),
    sectorsM,
    laps: [
      { ...recording.lap, isBest: false, isShown: true },
      { ...recording.ref, isBest: true, isShown: false },
    ],
    zones: brakingZones(lap),
    pedals,
    gears: [...gears].sort((a, b) => a[0] - b[0]).map(([gear, seconds]) => ({ gear, seconds })),
  };
}
