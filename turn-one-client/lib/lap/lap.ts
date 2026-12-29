import type { Recording } from "./recording";

/** Speed is only known along the lap, so g-forces are worked out from it and the shape of the track. */
const G = 9.81;
const KMH = 1 / 3.6;

const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** Weighted average around the closed loop. The exported outline is rounded to whole units. */
function soften(values: number[], weights: number[]): number[] {
  const n = values.length;
  const half = (weights.length - 1) / 2;
  const total = weights.reduce((a, b) => a + b, 0);
  return values.map((_, i) => weights.reduce((sum, w, k) => sum + w * values[wrap(i + k - half, n)], 0) / total);
}

/** Seconds at every sample, stretched so the last one is the lap time. */
function timeFromSpeed(speed: number[], stepM: number, seconds: number): number[] {
  const time = [0];
  for (let i = 1; i < speed.length; i++) time.push(time[i - 1] + stepM / (((speed[i] + speed[i - 1]) / 2) * KMH));
  const correction = seconds / time[time.length - 1];
  return time.map((t) => t * correction);
}

/** A recording with everything that can be worked out from it at each point of the lap. */
export interface DrivenLap {
  /** Number of samples, one every `stepM` metres. */
  n: number;
  stepM: number;
  lengthM: number;
  /** Track outline in map units, y down. */
  x: number[];
  y: number[];
  /** Metres in one map unit. */
  metresPerUnit: number;
  /** At each sample, the direction away from the infield. Length 1. */
  outward: { x: number[]; y: number[] };
  speed: number[];
  refSpeed: number[];
  throttle: number[];
  brake: number[];
  gear: number[];
  /** Seconds behind the reference lap. */
  delta: number[];
  /** 1 while losing time, -1 while gaining, 0 in between. */
  trend: number[];
  /** How fast, in seconds per kilometre, without its sign. */
  trendRate: number[];
  /** Seconds since the start of the lap. */
  time: number[];
  /** The same for the reference lap. */
  refTime: number[];
  /** Cornering, positive in a right-hander. */
  lateralG: number[];
  longitudinalG: number[];
}

export function driveLap(source: Recording): DrivenLap {
  const { speed, refSpeed, throttle, brake, deltaS } = source.channels;
  const n = speed.length;
  const stepM = source.stepM;

  const bell = [1, 4, 8, 10, 8, 4, 1];
  const x = soften(soften(source.map.x, bell), bell);
  const y = soften(soften(source.map.y, bell), bell);
  let outline = 0;
  for (let i = 0; i < n; i++) outline += Math.hypot(x[wrap(i + 1, n)] - x[i], y[wrap(i + 1, n)] - y[i]);
  const metresPerUnit = source.trackLengthM / (outline || 1);

  let area = 0;
  for (let i = 0; i < n; i++) area += x[i] * y[wrap(i + 1, n)] - x[wrap(i + 1, n)] * y[i];
  const turn = area > 0 ? 1 : -1;
  const outward = { x: [] as number[], y: [] as number[] };
  for (let i = 0; i < n; i++) {
    const [dx, dy] = [x[wrap(i + 4, n)] - x[wrap(i - 4, n)], y[wrap(i + 4, n)] - y[wrap(i - 4, n)]];
    const length = Math.hypot(dx, dy) || 1;
    outward.x.push((turn * dy) / length);
    outward.y.push((-turn * dx) / length);
  }

  // The box reads 0 while a gear engages: keep showing the last real one.
  const gear = source.channels.gear.slice();
  for (let i = 1; i < n; i++) if (!gear[i]) gear[i] = gear[i - 1];

  const time = source.channels.time ?? timeFromSpeed(speed, stepM, source.lap.timeMs / 1000);

  const three = [1, 1, 1];
  const even = soften(speed, three);
  // Curvature of the circle through three points of the outline.
  const curvature = soften(
    x.map((_, i) => {
      const [a, b, c] = [wrap(i - 3, n), i, wrap(i + 3, n)].map((k) => [x[k] * metresPerUnit, y[k] * metresPerUnit]);
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      return (
        (2 * area) / (Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]) * Math.hypot(c[0] - a[0], c[1] - a[1]) || 1)
      );
    }),
    three,
  );
  const lateralG = source.channels.lateralG ?? even.map((v, i) => ((v * KMH) ** 2 * curvature[i]) / G);
  const longitudinalG = source.channels.longitudinalG ?? even.map((v, i) => {
    const [a, b] = [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
    return (v * KMH * ((even[b] - even[a]) * KMH)) / ((b - a) * stepM) / G;
  });

  // Losing or gaining, without flicker shorter than 70 m.
  const rate = deltaS.map((_, i) => {
    const [a, b] = [Math.max(0, i - 7), Math.min(n - 1, i + 7)];
    return ((deltaS[b] - deltaS[a]) / ((b - a) * stepM)) * 1000;
  });
  const trend = rate.map((r) => (r > 0.25 ? 1 : r < -0.25 ? -1 : 0));
  for (let i = 0, j = 0; i < n; i = j) {
    for (j = i; j < n && trend[j] === trend[i]; ) j++;
    if (i && j < n && j - i < 7) trend.fill(trend[i - 1], i, j);
  }

  return {
    n,
    stepM,
    lengthM: source.trackLengthM,
    x,
    y,
    metresPerUnit,
    outward,
    speed,
    refSpeed,
    throttle,
    brake,
    gear,
    delta: deltaS,
    trend,
    trendRate: soften(soften(rate.map(Math.abs), Array(11).fill(1)), Array(11).fill(1)),
    time,
    refTime: time.map((t, i) => t - deltaS[i]),
    lateralG,
    longitudinalG,
  };
}

/** A channel's value `metres` into the lap. */
export function valueAt(lap: Pick<DrivenLap, "n" | "stepM">, channel: number[], metres: number): number {
  const f = Math.max(0, Math.min(lap.n - 1, metres / lap.stepM));
  const i = Math.floor(f);
  const next = Math.min(lap.n - 1, i + 1);
  return channel[i] + (channel[next] - channel[i]) * (f - i);
}

/** Metres driven after `seconds`; pass `refTime` for where the reference lap was. */
export function metresAt(lap: DrivenLap, seconds: number, time = lap.time): number {
  const { n, stepM } = lap;
  if (seconds <= 0) return 0;
  if (seconds >= time[n - 1]) return (n - 1) * stepM;
  let low = 0;
  let high = n - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (time[middle] <= seconds) low = middle;
    else high = middle;
  }
  return (low + (seconds - time[low]) / (time[high] - time[low] || 1)) * stepM;
}

export const sampleAt = (lap: DrivenLap, seconds: number) => Math.min(lap.n - 1, Math.round(metresAt(lap, seconds) / lap.stepM));
export const lapSeconds = (lap: DrivenLap) => lap.time[lap.n - 1];
