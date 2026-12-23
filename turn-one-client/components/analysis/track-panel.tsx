"use client";

import { TrackMapV2 } from "@/components/dashboard/simracing/charts/track-map-v2";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { ANALYSIS_PANELS } from "@/lib/workbench/levels";

import type { Series } from "./use-series";

export function TrackPanel({ isPicked, isLoading, series }: { isPicked: boolean; isLoading: boolean; series: Series }) {
  const { overlay, mapLaps, fallback } = series;
  return (
    <Panel title={ANALYSIS_PANELS.track} drawing className="flex-1">
      {!isPicked ? (
        <PanelNote>Pick two laps to see their lines on the circuit.</PanelNote>
      ) : !overlay || !mapLaps.length ? (
        <PanelNote>{isLoading ? "Loading the laps…" : "There is nothing to draw for these laps."}</PanelNote>
      ) : (
        <TrackMapV2 centerline={overlay.track?.centerline ?? null} laps={mapLaps} referenceLapId={overlay.refLapId} fallbackSamples={fallback?.samples} fallbackRaw={fallback?.raw} />
      )}
    </Panel>
  );
}
