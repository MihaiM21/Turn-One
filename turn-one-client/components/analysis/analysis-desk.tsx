"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

import { CursorSyncProvider } from "@/components/dashboard/simracing/charts/uplot";
import { Desk } from "@/components/workbench/desk";
import { orderedLapIds, readSelection, writeSelection, type Selection } from "@/lib/simracing/analysis-selection";
import { ANALYSIS_LAYOUTS, ANALYSIS_PANELS, type AnalysisPanelId } from "@/lib/workbench/levels";

import { CornersPanel } from "./corners-panel";
import { LapsPanel } from "./laps-panel";
import { TracesPanel } from "./traces-panel";
import { TrackPanel } from "./track-panel";
import { useAnalysisData } from "./use-analysis-data";
import { useSeries } from "./use-series";

const IDS = Object.keys(ANALYSIS_PANELS) as AnalysisPanelId[];

/** Laps from different sessions on one distance axis. */
export function AnalysisDesk() {
  const query = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const selection = useMemo(() => readSelection(query), [query]);
  const change = useCallback(
    (next: Selection) => {
      const text = writeSelection(query.toString(), next);
      router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
    },
    [query, router, pathname],
  );

  const ordered = useMemo(() => orderedLapIds(selection), [selection]);
  const data = useAnalysisData(selection.trackId, selection.refLapId, ordered);
  const series = useSeries(data.overlay, data.corners, ordered);
  const isPicked = selection.refLapId !== null && selection.lapIds.length >= 2;

  const panel = (id: AnalysisPanelId) => {
    switch (id) {
      case "laps":
        return { node: <LapsPanel selection={selection} onChange={change} overlay={data.overlay} series={series} error={data.error} isPlanGated={data.isPlanGated} /> };
      case "traces":
        return { node: <TracesPanel isPicked={isPicked} isLoading={data.loading} series={series} /> };
      case "track":
        return { stacked: "max-stage:h-[340px]", node: <TrackPanel isPicked={isPicked} isLoading={data.loading} series={series} /> };
      case "corners":
        return { node: <CornersPanel isPicked={isPicked} isLoading={data.loading} corners={data.corners} series={series} /> };
    }
  };

  return (
    <CursorSyncProvider>
      <Desk page="analysis" ids={IDS} names={ANALYSIS_PANELS} layouts={ANALYSIS_LAYOUTS} panel={panel} />
    </CursorSyncProvider>
  );
}
