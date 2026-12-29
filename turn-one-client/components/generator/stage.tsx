"use client";

import { useCallback, useState, type ReactNode } from "react";

import { ChartErrorBoundary } from "@/components/admin/export-graphs/chart-error-boundary";
import { ChartViewport } from "@/components/plot-viewport/chart-viewport";
import { plainWords } from "@/lib/plots/plain-words";
import type { PlotDefinition, PlotFetchContext } from "@/lib/plots/types";
import type { AdvancedPlotSettings } from "@/types/plot-types";

import { Sketch } from "./sketch";

/** Plots size themselves from `chartHeight`, so full screen has to ask for more: the dialog less its heading. */
const fullHeight = () => Math.max(400, Math.round(window.innerHeight * 0.92) - 90);

/** The height of an element as it is laid out, and a ref to put on it. */
export function useHeight(): [number, (element: HTMLElement | null) => (() => void) | undefined] {
  const [height, setHeight] = useState(0);
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHeight(Math.round(entry.contentRect.height)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [height, ref];
}

interface MadeChartProps {
  plot: PlotDefinition;
  data: unknown;
  ctx: PlotFetchContext;
  settings: AdvancedPlotSettings;
  title?: string;
}

/** A chart with its zoom, and its few numbers large under it. */
export function MadeChart({ plot, data, ctx, settings, title = plot.title }: MadeChartProps) {
  const stats = plot.stats?.(data, ctx);
  return (
    <>
      <ChartErrorBoundary resetKey={data}>
        <ChartViewport title={title} domainZoomable={plot.domainZoomable}>
          {({ isExpanded }) => plot.render(data, isExpanded ? { ...settings, chartHeight: fullHeight() } : settings, ctx)}
        </ChartViewport>
      </ChartErrorBoundary>
      {stats?.length ? (
        <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] border-t border-panel-line">
          {stats.map((s) => (
            <div key={s.label} className="border-panel-line py-3 pr-4 not-first:border-l not-first:pl-4">
              <dt className="text-fine text-ink-dim">{s.label}</dt>
              <dd className="font-figures text-2xl font-semibold leading-tight text-ink">{s.value}</dd>
              {s.sub ? <dd className="truncate text-fine text-ink-mid">{s.sub}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
    </>
  );
}

/** Before there is a chart: what this one shows, and how to read it. */
export function Poster({ plot, note }: { plot: PlotDefinition; note?: ReactNode }) {
  const { whatItShows, howToRead } = plainWords(plot);
  return (
    <div className="grid flex-1 place-items-center px-edge py-6">
      <div className="grid w-full max-w-[880px] items-center gap-x-10 gap-y-6 @[720px]:grid-cols-[1.15fr_1fr]">
        <Sketch plot={plot.key} className="w-full" />
        <div>
          <h3 className="font-[family-name:var(--font-barlow-condensed)] text-4xl font-bold leading-none text-ink">{plot.title}</h3>
          <p className="mt-2.5 text-pretty text-title leading-snug text-ink-mid">{whatItShows}</p>
          {howToRead.length ? (
            <ul className="mt-3 space-y-1.5 text-body leading-snug text-ink-mid">
              {howToRead.slice(0, 3).map((how) => (
                <li key={how} className="relative pl-4 before:absolute before:left-0 before:top-[0.55em] before:h-px before:w-2 before:bg-ink-dim">
                  {how}
                </li>
              ))}
            </ul>
          ) : null}
          {note}
        </div>
      </div>
    </div>
  );
}
