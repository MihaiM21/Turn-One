import { savedChoice } from "@/lib/saved-choice";

/** Everything is recorded and kept in km/h, °C and psi. A unit is only how it is written down. */
export interface Unit {
  name: string;
  of: (recorded: number) => number;
  digits: number;
}

const speed = {
  kmh: { name: "km/h", of: (kmh) => kmh, digits: 0 },
  mph: { name: "mph", of: (kmh) => kmh * 0.621371, digits: 0 },
} satisfies Record<string, Unit>;

const temperature = {
  c: { name: "°C", of: (c) => c, digits: 0 },
  f: { name: "°F", of: (c) => c * 1.8 + 32, digits: 0 },
} satisfies Record<string, Unit>;

const pressure = {
  psi: { name: "psi", of: (psi) => psi, digits: 1 },
  bar: { name: "bar", of: (psi) => psi * 0.0689476, digits: 2 },
} satisfies Record<string, Unit>;

export const UNITS = { speed, temperature, pressure };

export interface UnitChoice {
  speed: keyof typeof speed;
  temperature: keyof typeof temperature;
  pressure: keyof typeof pressure;
}

export const DEFAULT_UNITS: UnitChoice = { speed: "kmh", temperature: "c", pressure: "psi" };

/** What isn't one of ours, or isn't there, is as if it was never picked. */
export function parseUnits(saved: string): UnitChoice | null {
  try {
    const found: unknown = JSON.parse(saved);
    if (typeof found !== "object" || found === null) return null;
    const pick = <K extends keyof UnitChoice>(what: K) => {
      const value = (found as Record<string, unknown>)[what];
      return typeof value === "string" && Object.hasOwn(UNITS[what], value) ? (value as UnitChoice[K]) : DEFAULT_UNITS[what];
    };
    return { speed: pick("speed"), temperature: pick("temperature"), pressure: pick("pressure") };
  } catch {
    return null;
  }
}

const units = savedChoice("t1.units", parseUnits, JSON.stringify);
export const chosenUnits = (): UnitChoice => units.get() ?? DEFAULT_UNITS;
export const chooseUnits = units.set;
export const onUnitsChange = units.onChange;

export const KMH: Unit = speed.kmh;

/** The figure on its own: the unit is in the title above it. */
export const inUnit = (unit: Unit, recorded: number): string => unit.of(recorded).toFixed(unit.digits);
export const withUnit = (unit: Unit, recorded: number): string => `${inUnit(unit, recorded)} ${unit.name}`;
