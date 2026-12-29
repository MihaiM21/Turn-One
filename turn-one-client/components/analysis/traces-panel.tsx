"use client";

import { useEffect, useRef, useState } from "react";

import { UPlotDelta, UPlotTraces } from "@/components/dashboard/simracing/charts/uplot";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useIsWide } from "@/hooks/use-is-wide";
import { SIM_PLOTS } from "@/lib/simracing/plot-catalog";
import { ANALYSIS_PANELS } from "@/lib/workbench/levels";

import { PlotView } from "./plot-view";
import type { Series } from "./use-series";

const PLOTS = SIM_PLOTS.filter((p) => p.category !== "corners");
const VIEWS = [{ value: "traces", label: "Gap and traces" }, ...PLOTS.map((p) => ({ value: p.key, label: p.title }))];
const DELTA_HEIGHT = 120;
/** The gap chart, the line above it and the space under it. */
const ABOVE_TRACES = DELTA_HEIGHT + 40;

export function TracesPanel({ isPicked, isLoading, series }: { isPicked: boolean; isLoading: boolean; series: Series }) {
  const [view, setView] = useState("traces");
  const isWide = useIsWide();
  const { ref, height } = useHeight();
  const plot = PLOTS.find((p) => p.key === view);
  const { overlay, x, traceLaps, deltaLaps, refEntry, plots } = series;
  return (
    <Panel title={ANALYSIS_PANELS.traces} className="flex-1" tools={isPicked && overlay ? <Select label="Show" hideLabel compact value={view} options={VIEWS} onChange={setView} /> : null}>
      <div ref={ref} className="h-full">
        {!isPicked ? (
          <PanelNote>Pick at least two laps to see their traces.</PanelNote>
        ) : !overlay || !plots ? (
          <PanelNote>{isLoading ? "Loading the laps…" : "There is nothing to draw for these laps."}</PanelNote>
        ) : plot ? (
          <PlotView key={plot.key} plot={plot} ctx={plots} />
        ) : (
          <div className="pb-2">
            {deltaLaps.length ? (
              <UPlotDelta x={x} laps={deltaLaps} referenceLabel={refEntry ? `lap ${refEntry.lapNumber}` : "the reference"} corners={refEntry?.corners} height={DELTA_HEIGHT} />
            ) : null}
            <UPlotTraces
              x={x}
              laps={traceLaps}
              cornerSource={traceLaps.find((l) => l.dashed) ?? traceLaps[0]}
              sectorBoundariesM={overlay.track?.sectorBoundariesM}
              fillHeight={isWide && height ? height - ABOVE_TRACES : undefined}
            />
          </div>
        )}
      </div>
    </Panel>
  );
}

/** How tall the panel's inside is, in steps, so that resizing it doesn't redraw at every pixel. */
function useHeight() {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setHeight(Math.floor(entry.contentRect.height / 24) * 24));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, height };
}
