import { inUnit, KMH, withUnit, type Unit } from "@/lib/units";

import { valueAt, type DrivenLap } from "./lap";

/** A corner as the lap processor describes it: its slowest point and the stretch it takes up, metres. */
export interface CornerSpan {
  apexM: number;
  fromM: number;
  toM: number;
  /** The turn itself, where its slowest point is looked for. The whole stretch when it isn't given. */
  turn?: { fromM: number; toM: number };
  /** What the track's profile calls it: its number there, and its name when somebody gave it one. */
  name?: string;
  place?: string;
}

export interface Corner extends CornerSpan {
  /** 1, 2, 3… in driving order, among the ones shown. */
  number: number;
  /** "T8" */
  name: string;
  /** Seconds lost in it; negative when it gained. */
  lossS: number;
  /** Of that, before and after the slowest point. */
  lossInS: number;
  lossOutS: number;
  /** Slowest speed, km/h. */
  minSpeed: number;
  refMinSpeed: number;
  /** Seconds spent in it. */
  timeS: number;
  refTimeS: number;
  /** Metres from the start of braking to the slowest point; null when there is no braking for it. */
  brakesBeforeM: number | null;
  /** Metres from the slowest point to full throttle. */
  fullThrottleAfterM: number | null;
  /** % */
  peakBrake: number;
  peakLateralG: number;
}

/** Below this the driver isn't really braking, and above this the throttle is wide open. */
export const BRAKING = 5;
export const FULL_THROTTLE = 98;

const round2 = (v: number) => Math.round(v * 100) / 100;

export function measureCorners(lap: DrivenLap, spans: CornerSpan[]): Corner[] {
  const { stepM, n } = lap;
  const at = (metres: number) => Math.round(metres / stepM);
  const gapAt = (metres: number) => valueAt(lap, lap.delta, metres);

  return spans.map(({ apexM, fromM, toM, turn, name, place }, i) => {
    const [from, apex, to] = [at(fromM), at(apexM), at(toM)];

    // Back from the slowest point to where this corner's braking began.
    let brake = apex;
    while (brake > 0 && lap.brake[brake] < BRAKING && brake > from - 12) brake--;
    let brakesBeforeM: number | null = null;
    if (lap.brake[brake] >= BRAKING) {
      while (brake > 0 && lap.brake[brake - 1] >= BRAKING) brake--;
      brakesBeforeM = apexM - brake * stepM;
    }
    let gas = apex;
    while (gas < n && lap.throttle[gas] < FULL_THROTTLE) gas++;

    const span = (channel: number[]) => channel.slice(from, to + 1);
    const slowest = (speed: number[]) => Math.round(Math.min(...(turn ? speed.slice(at(turn.fromM), at(turn.toM) + 1) : span(speed))));
    return {
      apexM,
      fromM,
      toM,
      number: i + 1,
      name: name ?? `T${i + 1}`,
      place,
      lossS: round2(gapAt(toM) - gapAt(fromM)),
      lossInS: gapAt(apexM) - gapAt(fromM),
      lossOutS: gapAt(toM) - gapAt(apexM),
      minSpeed: slowest(lap.speed),
      refMinSpeed: slowest(lap.refSpeed),
      timeS: valueAt(lap, lap.time, toM) - valueAt(lap, lap.time, fromM),
      refTimeS: valueAt(lap, lap.refTime, toM) - valueAt(lap, lap.refTime, fromM),
      brakesBeforeM,
      fullThrottleAfterM: gas < n ? gas * stepM - apexM : null,
      peakBrake: Math.round(Math.max(...lap.brake.slice(Math.max(0, from - 4), apex + 2))),
      peakLateralG: Math.max(...span(lap.lateralG).map(Math.abs)),
    };
  });
}

/** A corner that lost more than this is always worth talking about, seconds. */
const COSTLY_S = 0.3;
/** Anything smaller either way is noise. */
export const LEVEL_S = 0.1;
/** Smaller differences in slowest speed aren't worth a sentence, km/h. */
const SAME_SPEED = 3;

/** Where "costly" starts for a lap. Between two close laps the bigger of the small losses are the story. */
export function costlyFrom(corners: Corner[]): number {
  return corners.some((c) => c.lossS > COSTLY_S) ? COSTLY_S : LEVEL_S;
}

export const costliest = (corners: Corner[]) => {
  const from = costlyFrom(corners);
  return corners.filter((c) => c.lossS > from).sort((a, b) => b.lossS - a.lossS);
};

export type Tone = "lost" | "gained" | "level";
export const toneOf = (seconds: number): Tone => (seconds > LEVEL_S ? "lost" : seconds < -LEVEL_S ? "gained" : "level");

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** What happened in a corner, for someone who doesn't read charts. */
export function describeCorner({ minSpeed, refMinSpeed }: Corner, refName = "your best lap", speed: Unit = KMH): string {
  const difference = minSpeed - refMinSpeed;
  if (difference < -SAME_SPEED) return `Slowed to ${withUnit(speed, minSpeed)}. ${capital(refName)} kept ${inUnit(speed, refMinSpeed)}.`;
  if (difference > SAME_SPEED) return `Kept ${withUnit(speed, minSpeed)}, ${Number(inUnit(speed, minSpeed)) - Number(inUnit(speed, refMinSpeed))} more than ${refName}.`;
  return `Same slowest speed as ${refName}.`;
}

/** The same in as few words as fit beside other things. */
export function cornerInShort({ minSpeed, refMinSpeed }: Corner, refName = "your best lap", speed: Unit = KMH): string {
  return `${withUnit(speed, minSpeed)}, ${Math.abs(minSpeed - refMinSpeed) > SAME_SPEED ? `${refName.replace("your ", "")} ${inUnit(speed, refMinSpeed)}` : "the same"}`;
}

/** What to do about it: where the time went, where the braking is, and a number to aim for. */
export function adviseCorner(c: Corner, speed: Unit = KMH): string {
  const parts: string[] = [];
  if (c.lossS > LEVEL_S) {
    const after = c.lossOutS > c.lossInS;
    parts.push(`Most of it goes ${after ? "after" : "before"} the slowest point: ${(after ? c.lossOutS : c.lossInS).toFixed(2)} s.`);
  }
  if (c.brakesBeforeM) parts.push(`You brake ${c.brakesBeforeM} m before it.`);
  if (c.minSpeed - c.refMinSpeed < -SAME_SPEED) parts.push(`Next lap, aim for ${withUnit(speed, c.refMinSpeed)} there.`);
  return parts.join(" ");
}
