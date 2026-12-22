"use client";

import { useSyncExternalStore } from "react";

import { chosenUnits, DEFAULT_UNITS, onUnitsChange, UNITS, type Unit, type UnitChoice } from "@/lib/units";

/** What the driver picked in Settings, by name. */
export const useUnitChoice = (): UnitChoice => useSyncExternalStore(onUnitsChange, chosenUnits, () => DEFAULT_UNITS);

/** How to write speeds, temperatures and pressures. */
export function useUnits(): { speed: Unit; temperature: Unit; pressure: Unit } {
  const choice = useUnitChoice();
  return { speed: UNITS.speed[choice.speed], temperature: UNITS.temperature[choice.temperature], pressure: UNITS.pressure[choice.pressure] };
}
