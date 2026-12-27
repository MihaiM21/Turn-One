"use client";

import { Panel, PanelNote } from "@/components/workbench/panel";
import type { Selection } from "@/lib/simracing/analysis-selection";
import type { LapOverlayDto } from "@/lib/simracing/protocol";
import { ANALYSIS_PANELS } from "@/lib/workbench/levels";

import { LapPicker } from "./lap-picker";
import type { Series } from "./use-series";

interface LapsPanelProps {
  selection: Selection;
  onChange: (next: Selection) => void;
  overlay: LapOverlayDto | null;
  series: Series;
  error: string | null;
  isPlanGated: boolean;
}

export function LapsPanel({ selection, onChange, overlay, series, error, isPlanGated }: LapsPanelProps) {
  return (
    <Panel title={ANALYSIS_PANELS.laps} className="flex-1">
      {error ? (
        <p role="alert" className="px-edge pb-2 leading-snug text-lost">
          {error} Pick other laps.
        </p>
      ) : null}
      {isPlanGated ? <PanelNote>Comparing more than two laps, or other drivers’ laps, needs a paid plan.</PanelNote> : null}
      <LapPicker selection={selection} onChange={onChange} overlay={overlay} series={series} />
    </Panel>
  );
}
