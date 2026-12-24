import { lapSeconds, metresAt, valueAt, type DrivenLap } from "@/lib/lap/lap";
import { clamp } from "./math";

/** The car on its lap at one moment. */
export interface CarMotion {
  /** Seconds since the start of the lap. */
  seconds: number;
  distanceM: number;
  /** km/h */
  speed: number;
  gear: number;
  /** Pedals, 0 to 100. */
  throttle: number;
  brake: number;
  /** Radians the wheels have turned. */
  rolled: number;
  /** Radians at the front wheels, positive to the left. */
  steer: number;
  pitch: number;
  roll: number;
}

const WHEEL_RADIUS_M = 0.33;

/** Share of the way to go in `dt` seconds, the same at any frame rate. */
export const approach = (dt: number, perSecond: number) => 1 - Math.exp(-dt * perSecond);

export const startMotion = (lap: DrivenLap, seconds: number): CarMotion =>
  advance(lap, { seconds, distanceM: 0, speed: 0, gear: 1, throttle: 0, brake: 0, rolled: 0, steer: 0, pitch: 0, roll: 0 }, 0, 1);

/** Drives on for `dt` seconds. The body leans and the wheels steer from the lap's own g-forces. */
export function advance(lap: DrivenLap, car: CarMotion, dt: number, settle?: number): CarMotion {
  const seconds = (car.seconds + dt) % lapSeconds(lap);
  const distanceM = metresAt(lap, seconds);
  const speed = valueAt(lap, lap.speed, distanceM);
  const lateral = valueAt(lap, lap.lateralG, distanceM);
  const longitudinal = valueAt(lap, lap.longitudinalG, distanceM);
  // Less steering for the same g the faster it goes. Lateral g is measured on a map with y down.
  const steer = clamp(-lateral / 1.6, -1, 1) * 0.2 * clamp(150 / speed, 0.35, 1.5);
  const roll = clamp(lateral, -1.6, 1.6) * -0.012;
  const pitch = clamp(longitudinal, -1.8, 0.6) * -0.012;
  return {
    seconds,
    distanceM,
    speed,
    gear: lap.gear[Math.min(lap.n - 1, Math.round(distanceM / lap.stepM))],
    throttle: valueAt(lap, lap.throttle, distanceM),
    brake: valueAt(lap, lap.brake, distanceM),
    rolled: (car.rolled + ((speed / 3.6) * dt) / WHEEL_RADIUS_M) % (Math.PI * 2),
    steer: car.steer + (steer - car.steer) * (settle ?? approach(dt, 7.7)),
    roll: car.roll + (roll - car.roll) * (settle ?? approach(dt, 6.3)),
    pitch: car.pitch + (pitch - car.pitch) * (settle ?? approach(dt, 6.3)),
  };
}

const LIGHTS_CYCLE_S = 9.4;
/** The start: nothing, five lights one by one, a wait, and out. */
export function startLights(seconds: number): { lit: number; out: boolean } {
  const t = seconds % LIGHTS_CYCLE_S;
  if (t < 0.5 || t >= 6.4) return { lit: 0, out: t >= 6.4 };
  if (t >= 5.1) return { lit: 5, out: false };
  const on = Math.min(5, (t - 0.5) / 0.85);
  return { lit: Math.min(5, Math.floor(on) + clamp((on % 1) * 5)), out: false };
}
