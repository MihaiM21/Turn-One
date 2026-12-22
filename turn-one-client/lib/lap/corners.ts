import { valueAt, type DrivenLap } from "./lap";

/** A corner as the lap processor describes it: its slowest point and the stretch it takes up, metres. */
export interface CornerSpan {
  apexM: number;
  fromM: number;
  toM: number;
}

export interface Corner extends CornerSpan {
  /** 1, 2, 3… in driving order. */
  number: number;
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

  return spans.map(({ apexM, fromM, toM }, i) => {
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
    return {
      apexM,
      fromM,
      toM,
      number: i + 1,
      name: `T${i + 1}`,
      lossS: round2(gapAt(toM) - gapAt(fromM)),
      lossInS: gapAt(apexM) - gapAt(fromM),
      lossOutS: gapAt(toM) - gapAt(apexM),
      minSpeed: Math.min(...span(lap.speed)),
      refMinSpeed: Math.min(...span(lap.refSpeed)),
      timeS: valueAt(lap, lap.time, toM) - valueAt(lap, lap.time, fromM),
      refTimeS: valueAt(lap, lap.refTime, toM) - valueAt(lap, lap.refTime, fromM),
      brakesBeforeM,
      fullThrottleAfterM: gas < n ? gas * stepM - apexM : null,
      peakBrake: Math.max(...lap.brake.slice(Math.max(0, from - 4), apex + 2)),
      peakLateralG: Math.max(...span(lap.lateralG).map(Math.abs)),
    };
  });
}

/** A corner that lost more than this is worth talking about, seconds. */
export const COSTLY_S = 0.3;
/** Anything smaller either way is noise. */
export const LEVEL_S = 0.1;
/** Smaller differences in slowest speed aren't worth a sentence, km/h. */
const SAME_SPEED = 3;

export const costliest = (corners: Corner[]) => corners.filter((c) => c.lossS > COSTLY_S).sort((a, b) => b.lossS - a.lossS);

export type Tone = "lost" | "gained" | "level";
export const toneOf = (seconds: number): Tone => (seconds > LEVEL_S ? "lost" : seconds < -LEVEL_S ? "gained" : "level");

/** What happened in a corner, for someone who doesn't read charts. */
export function describeCorner({ minSpeed, refMinSpeed }: Corner): string {
  const difference = minSpeed - refMinSpeed;
  if (difference < -SAME_SPEED) return `Slowed to ${minSpeed} km/h. Your best lap kept ${refMinSpeed}.`;
  if (difference > SAME_SPEED) return `Kept ${minSpeed} km/h, ${difference} more than your best lap.`;
  return "Same slowest speed as your best lap.";
}

/** The same in as few words as fit beside other things. */
export function cornerInShort({ minSpeed, refMinSpeed }: Corner): string {
  return Math.abs(minSpeed - refMinSpeed) > SAME_SPEED ? `${minSpeed} km/h, best lap ${refMinSpeed}` : `${minSpeed} km/h, the same`;
}

/** What to do about it: where the time went, where the braking is, and a number to aim for. */
export function adviseCorner(c: Corner): string {
  const parts: string[] = [];
  if (c.lossS > LEVEL_S) {
    const after = c.lossOutS > c.lossInS;
    parts.push(`Most of it goes ${after ? "after" : "before"} the slowest point: ${(after ? c.lossOutS : c.lossInS).toFixed(2)} s.`);
  }
  if (c.brakesBeforeM) parts.push(`You brake ${c.brakesBeforeM} m before it.`);
  if (c.minSpeed - c.refMinSpeed < -SAME_SPEED) parts.push(`Next lap, aim for ${c.refMinSpeed} km/h there.`);
  return parts.join(" ");
}
