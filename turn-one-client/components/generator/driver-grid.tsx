"use client";

import { ALL_DRIVERS_VALUE } from "@/components/plot-generator/all-drivers";
import { toolClass } from "@/components/workbench/panel";
import type { DriverRequirement } from "@/lib/plots/types";
import { cn } from "@/lib/utils";

import type { PlotSetup } from "./use-plot-setup";

export interface GridDriver {
  code: string;
  team?: string;
  color?: string;
}

const SAYS: Record<DriverRequirement["kind"], string> = {
  none: "",
  single: "Pick a driver",
  "single-optional": "Everybody, or one driver",
  pair: "Pick two drivers",
  multi: "Pick the drivers",
};

/** The grid, two by two: a column for each team, under its colour. */
export function DriverGrid({ requirement, grid, setup }: { requirement: DriverRequirement; grid: GridDriver[]; setup: PlotSetup }) {
  const { kind } = requirement;
  if (kind === "none") return null;
  const { driver1, driver2, multiDrivers, setDriver1, setDriver2, setMultiDrivers } = setup;
  const picked = kind === "multi" ? multiDrivers : kind === "pair" ? [driver1, driver2] : [driver1];
  const max = requirement.kind === "multi" ? requirement.max : undefined;
  const isFull = max !== undefined && multiDrivers.length >= max;
  const everybody = kind === "multi" ? !multiDrivers.length : driver1 === ALL_DRIVERS_VALUE;

  const pick = (code: string) => {
    if (kind === "multi") return setMultiDrivers(picked.includes(code) ? multiDrivers.filter((d) => d !== code) : [...multiDrivers, code]);
    if (kind !== "pair") return setDriver1(code);
    if (picked.includes(code)) return;
    // The one picked first makes room.
    setDriver1(driver2);
    setDriver2(code);
  };

  const hint = requirement.kind === "multi" ? (requirement.emptyHint ?? (requirement.emptyMeansAll ? "Nobody picked means everybody." : undefined)) : undefined;
  const columns = Array.from({ length: Math.ceil(grid.length / 2) }, (_, i) => grid.slice(i * 2, i * 2 + 2));
  return (
    <div role="group" aria-label={SAYS[kind]} className="border-t border-panel-line px-edge py-2.5">
      <div className="flex min-h-7 items-center gap-2">
        <p className="font-medium text-ink-mid">
          {SAYS[kind]}
          {max !== undefined ? `, ${max} at most` : ""}
        </p>
        {hint && everybody ? <p className="truncate text-ink-dim max-sm:hidden">{hint}</p> : null}
        <div className="ml-auto flex gap-1">
          {kind === "single-optional" ? (
            <button type="button" aria-pressed={everybody} onClick={() => setDriver1(ALL_DRIVERS_VALUE)} className={toolClass}>
              {requirement.allLabel ?? "All drivers"}
            </button>
          ) : null}
          {kind === "multi" && multiDrivers.length ? (
            <button type="button" onClick={() => setMultiDrivers([])} className={toolClass}>
              Clear
            </button>
          ) : null}
        </div>
      </div>
      <div className="mt-1.5 grid auto-cols-[minmax(52px,1fr)] grid-flow-col gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {columns.map((pair) => (
          <div key={pair[0].code} title={pair[0].team} className="grid gap-1 border-t-[3px] pt-1" style={{ borderColor: pair[0].color ?? "var(--panel-edge)" }}>
            {pair.map(({ code }) => {
              const place = picked.indexOf(code);
              const isOn = place >= 0;
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={isOn}
                  disabled={!isOn && isFull}
                  onClick={() => pick(code)}
                  className={cn(
                    "press h-11 rounded-key font-figures text-sm font-semibold disabled:opacity-35 lg:h-7",
                    isOn ? "bg-panel-active text-ink shadow-[var(--key-lit)]" : "bg-panel text-ink-mid hover:bg-panel-raised hover:text-ink",
                  )}
                >
                  {code}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
