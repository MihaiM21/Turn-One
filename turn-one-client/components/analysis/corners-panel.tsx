"use client";

import { useState } from "react";

import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { SIM_PLOTS } from "@/lib/simracing/plot-catalog";
import type { CornerCompareDto } from "@/lib/simracing/protocol";
import { ANALYSIS_PANELS } from "@/lib/workbench/levels";

import { CornerTable } from "./corner-table";
import { PlotView } from "./plot-view";
import type { Series } from "./use-series";

const PLOTS = SIM_PLOTS.filter((p) => p.category === "corners");
const VIEWS = [{ value: "table", label: "Table" }, ...PLOTS.map((p) => ({ value: p.key, label: p.title }))];

export function CornersPanel({ isPicked, isLoading, corners, series }: { isPicked: boolean; isLoading: boolean; corners: CornerCompareDto | null; series: Series }) {
  const [view, setView] = useState("table");
  const plot = PLOTS.find((p) => p.key === view);
  return (
    <Panel title={ANALYSIS_PANELS.corners} className="flex-1" tools={isPicked && corners ? <Select label="Show" hideLabel compact value={view} options={VIEWS} onChange={setView} /> : null}>
      {!isPicked ? (
        <PanelNote>Pick two laps to compare them corner by corner.</PanelNote>
      ) : !corners ? (
        <PanelNote>{isLoading ? "Loading the corners…" : "The corners of these laps couldn’t be compared."}</PanelNote>
      ) : plot && series.plots ? (
        <PlotView key={plot.key} plot={plot} ctx={series.plots} />
      ) : (
        <CornerTable data={corners} laps={series.cornerLaps} />
      )}
    </Panel>
  );
}
