import { ALL_DRIVERS_VALUE } from "@/components/plot-generator/all-drivers";
import type { DriverRequirement, PlotDefinition, PlotFetchContext } from "@/lib/plots/types";
import type { AdvancedPlotSettings } from "@/types/plot-types";
import type { ChartSettingsState } from "@/components/plot-generator/advanced-settings-panel";

/** What the generator keeps between visits. The Explore page writes it too. */
export const SAVED_KEY = "generator:last";

export interface Saved {
  plotType?: string;
  year?: string;
  session?: string;
}

export function parseSaved(raw: string | null): Saved {
  try {
    const found: unknown = JSON.parse(raw ?? "");
    if (typeof found !== "object" || found === null) return {};
    const text = (name: keyof Saved) => {
      const value = (found as Record<string, unknown>)[name];
      return typeof value === "string" ? value : undefined;
    };
    return { plotType: text("plotType"), year: text("year"), session: text("session") };
  } catch {
    return {};
  }
}

export interface PlotEntry {
  key: string;
  title: string;
  description: string;
  category: string;
}

const sentenceCase = (title: string) => title.charAt(0) + title.slice(1).toLowerCase();

/** The plots that match what was typed, under their categories, in the order given. */
export function groupPlots<P extends PlotEntry>(plots: readonly P[], query: string): { category: string; plots: P[] }[] {
  const q = query.trim().toLowerCase();
  const groups = new Map<string, P[]>();
  for (const plot of plots) {
    if (q && !plot.title.toLowerCase().includes(q) && !plot.description.toLowerCase().includes(q)) continue;
    const category = sentenceCase(plot.category);
    groups.set(category, [...(groups.get(category) ?? []), plot]);
  }
  return [...groups].map(([category, found]) => ({ category, plots: found }));
}

export interface DriverPick {
  driver1: string;
  driver2: string;
  multiDrivers: string[];
}

/** The drivers this plot uses, for the usage log. */
export function driversUsed(requirement: DriverRequirement, { driver1, driver2, multiDrivers }: DriverPick): string | undefined {
  let list: string[] = [];
  if (requirement.kind === "single") list = [driver1];
  else if (requirement.kind === "single-optional") list = driver1 === ALL_DRIVERS_VALUE ? [] : [driver1];
  else if (requirement.kind === "pair") list = [driver1, driver2];
  else if (requirement.kind === "multi") list = multiDrivers;
  const named = list.filter((d) => d && d !== "none");
  return named.length ? named.join(", ") : undefined;
}

/** A pick that isn't on this season's grid gives way to one that is. */
export function onGrid(grid: readonly string[], { driver1, driver2, multiDrivers }: DriverPick): DriverPick {
  return {
    driver1: driver1 === ALL_DRIVERS_VALUE || grid.includes(driver1) ? driver1 : (grid[0] ?? ""),
    driver2: grid.includes(driver2) ? driver2 : (grid[1] ?? ""),
    multiDrivers: multiDrivers.filter((d) => grid.includes(d)),
  };
}

/** The driver picked first when a plot is opened. */
export const firstDriverFor = (def: PlotDefinition, before: string, grid: readonly string[]) =>
  def.driverRequirement.kind === "single-optional" ? ALL_DRIVERS_VALUE : before === ALL_DRIVERS_VALUE ? (grid[0] ?? "") : before;

export const plotSettings = (chart: ChartSettingsState): AdvancedPlotSettings => ({
  showGrid: chart.showGrid,
  showLegend: chart.showLegend,
  animateChart: chart.animateChart,
  showDataLabels: chart.showDataLabels,
  chartHeight: parseInt(chart.chartHeight) || 700,
  lineThickness: parseInt(chart.lineThickness) || 2,
});

/** What a chart was made from, in one line. Only the drivers the plot really uses are named. */
export function describeContext(ctx: PlotFetchContext, requirement: DriverRequirement): string {
  const used = driversUsed(requirement, { driver1: ctx.driver1 ?? ALL_DRIVERS_VALUE, driver2: ctx.driver2 ?? "", multiDrivers: ctx.multiDrivers ?? [] });
  const drivers = used && [...new Set(used.split(", "))].join(" v ");
  return [String(ctx.year), ctx.eventName, ctx.sessionName, drivers].filter(Boolean).join(" · ");
}
