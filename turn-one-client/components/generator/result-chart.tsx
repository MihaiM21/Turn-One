"use client";

import { ChartErrorBoundary } from "@/components/admin/export-graphs/chart-error-boundary";
import { ChartViewport } from "@/components/plot-viewport/chart-viewport";
import { Figures } from "@/components/workbench/figures";
import type { PlotDefinition, PlotFetchContext } from "@/lib/plots/types";
import type { AdvancedPlotSettings } from "@/types/plot-types";

interface ResultChartProps {
  plot: PlotDefinition;
  data: unknown;
  ctx: PlotFetchContext;
  settings: AdvancedPlotSettings;
  title?: string;
}

/** Plots size themselves from `chartHeight`, so full screen has to ask for more: the dialog less its heading. */
const fullHeight = () => Math.max(400, Math.round(window.innerHeight * 0.92) - 90);

/** A made chart, with its zoom and its few numbers. */
export function ResultChart({ plot, data, ctx, settings, title = plot.title }: ResultChartProps) {
  const stats = plot.stats?.(data, ctx);
  return (
    <>
      <div className="px-2 pb-2">
        <ChartErrorBoundary resetKey={data}>
          <ChartViewport title={title} domainZoomable={plot.domainZoomable}>
            {({ isExpanded }) => plot.render(data, isExpanded ? { ...settings, chartHeight: fullHeight() } : settings, ctx)}
          </ChartViewport>
        </ChartErrorBoundary>
      </div>
      {stats?.length ? <Figures figures={stats.map((s) => ({ name: s.label, value: s.value, note: s.sub }))} /> : null}
    </>
  );
}
