import { formatSigned } from "./format";
import { valueAt } from "./lap";
import type { LapPart, LapView } from "./view";

export type ChannelId = "gap" | "speed" | "throttle" | "brake" | "gear" | "longitudinalG" | "lateralG";

export interface Channel {
  id: ChannelId;
  name: string;
  /** For the button that shows or hides it. */
  short: string;
  unit: string;
  /** Height next to the others. */
  weight: number;
  values: (lap: LapView) => number[];
  /** Bottom and top of its row, and where the rules go. */
  scale: (lap: LapView) => { low: number; high: number; rules: number[] };
  /** What to write for the point under the cursor. */
  read: (lap: LapView, metres: number) => string;
}

/** What each one is made of. */
const NEEDS: Partial<Record<ChannelId, LapPart>> = { throttle: "throttle", brake: "brake", gear: "gear", longitudinalG: "forces", lateralG: "forces" };

/** The part a channel is missing, or null when it can be drawn. The gap needs another lap instead. */
export const lackedBy = (lap: LapView, id: ChannelId): LapPart | null => {
  const part = NEEDS[id];
  return part && lap.lacks.includes(part) ? part : null;
};
export const isThere = (lap: LapView, id: ChannelId): boolean => !lackedBy(lap, id) && (id !== "gap" || lap.refNumber !== null);

/** Whole multiples of a round step inside a range, about `count` of them. */
function rules(low: number, high: number, count: number): number[] {
  const step = [0.5, 1, 2, 5, 10, 20, 50, 100, 200].find((s) => (high - low) / s <= count + 0.5) ?? 500;
  const out: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) out.push(v);
  return out;
}

const spread = (values: number[], below: number, above: number, count: number) => {
  const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
  const span = high - low || 1;
  return { low: low - span * below, high: high + span * above, rules: rules(low, high, count) };
};

/** Reverse is -1 on the wire. */
export const gearName = (gear: number) => (gear < 0 ? "R" : gear === 0 ? "N" : String(gear));

const pedal = { low: -4, high: 108, rules: [50] };
const whole = (values: (lap: LapView) => number[]) => (lap: LapView, metres: number) => String(Math.round(valueAt(lap, values(lap), metres)));

export const CHANNELS: Channel[] = [
  {
    id: "gap",
    name: "Gap",
    short: "Gap",
    unit: "s",
    weight: 1.7,
    values: (lap) => lap.delta,
    scale: (lap) => spread(lap.delta, 0.18, 0.09, 3),
    read: (lap, m) => formatSigned(valueAt(lap, lap.delta, m)),
  },
  {
    id: "speed",
    name: "Speed",
    short: "Speed",
    unit: "km/h",
    weight: 3.6,
    values: (lap) => lap.speed,
    scale: (lap) => {
      const all = [...lap.speed, ...lap.refSpeed];
      const [low, high] = [Math.min(...all), Math.max(...all)];
      return { low: low - 24, high: high + 12, rules: rules(low, high, 2) };
    },
    read: whole((lap) => lap.speed),
  },
  { id: "throttle", name: "Throttle", short: "Throttle", unit: "%", weight: 1, values: (lap) => lap.throttle, scale: () => pedal, read: whole((lap) => lap.throttle) },
  { id: "brake", name: "Brake", short: "Brake", unit: "%", weight: 1, values: (lap) => lap.brake, scale: () => pedal, read: whole((lap) => lap.brake) },
  {
    id: "gear",
    name: "Gear",
    short: "Gear",
    unit: "",
    weight: 1,
    values: (lap) => lap.gear,
    scale: (lap) => {
      const top = Math.max(...lap.gear);
      return { low: Math.min(0.4, Math.min(...lap.gear) - 0.6), high: top + 0.7, rules: [2, 4, 6, 8].filter((g) => g <= top) };
    },
    read: (lap, m) => gearName(lap.gear[Math.round(m / lap.stepM)]),
  },
  {
    id: "longitudinalG",
    name: "Accelerating and braking",
    short: "Long. g",
    unit: "g",
    weight: 1.2,
    values: (lap) => lap.longitudinalG,
    scale: (lap) => spread(lap.longitudinalG, 0.1, 0.2, 2),
    read: (lap, m) => formatSigned(valueAt(lap, lap.longitudinalG, m), 1),
  },
  {
    id: "lateralG",
    name: "Cornering",
    short: "Lat. g",
    unit: "g",
    weight: 1.2,
    values: (lap) => lap.lateralG,
    scale: (lap) => spread(lap.lateralG, 0.1, 0.1, 3),
    read: (lap, m) => formatSigned(valueAt(lap, lap.lateralG, m), 1),
  },
];
