"use client";

import { useState } from "react";

import { DEFAULT_CHART_SETTINGS, type ChartSettingsState } from "@/components/plot-generator/advanced-settings-panel";
import { firstDriverFor, onGrid, plotSettings } from "@/lib/generator/setup";
import type { PlotDefinition } from "@/lib/plots/types";

/** The plot picked and what goes in it, apart from the race. */
export function usePlotSetup(
  plots: ReadonlyMap<string, PlotDefinition>,
  first: PlotDefinition,
  grid: readonly string[],
  optionsFor: (def: PlotDefinition) => Record<string, unknown>,
  chart: ChartSettingsState = DEFAULT_CHART_SETTINGS,
) {
  const [key, setKey] = useState(first.key);
  const plot = plots.get(key) ?? first;
  const [picked, setPicked] = useState(() => ({ driver1: firstDriverFor(first, "VER", grid), driver2: "HAM", multiDrivers: [] as string[] }));
  const [options, setOptions] = useState(() => optionsFor(first));
  const [chartSettings, setChartSettings] = useState(chart);
  const [isAdvancedOpen, setAdvancedOpen] = useState(false);
  const drivers = onGrid(grid, picked);

  /** Nothing picked for one plot is carried silently into another. */
  const pick = (next: string) => {
    const def = plots.get(next);
    if (!def || next === key) return;
    setKey(next);
    setPicked((p) => ({ ...p, multiDrivers: [], driver1: firstDriverFor(def, p.driver1, grid) }));
    setOptions(optionsFor(def));
  };

  return {
    plot,
    pick,
    ...drivers,
    setDriver1: (driver1: string) => setPicked((p) => ({ ...p, driver1 })),
    setDriver2: (driver2: string) => setPicked((p) => ({ ...p, driver2 })),
    setMultiDrivers: (multiDrivers: string[]) => setPicked((p) => ({ ...p, multiDrivers })),
    options,
    setOption: (id: string, value: unknown) => setOptions((o) => ({ ...o, [id]: value })),
    chartSettings,
    settings: plotSettings(chartSettings),
    changeChart: (patch: Partial<ChartSettingsState>) => setChartSettings((s) => ({ ...s, ...patch })),
    isAdvancedOpen,
    setAdvancedOpen,
  };
}

export type PlotSetup = ReturnType<typeof usePlotSetup>;
