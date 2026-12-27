"use client";

import { createContext, useContext } from "react";

import { toneOf, type Corner } from "@/lib/lap/corners";
import { formatLapTime, formatMetres, formatSigned } from "@/lib/lap/format";
import type { BrakingZone, LapPart, LapRow, LapView } from "@/lib/lap/view";
import { missing } from "@/lib/lap/words";
import { cn } from "@/lib/utils";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { inUnit, type Unit } from "@/lib/units";
import { useLapState, useLapStore } from "./use-lap";

const TONE = { lost: "text-lost", gained: "text-gained", level: "text-ink-dim" } as const;
const metres = (value: number | null) => (value === null ? <None /> : `${value} m`);

/** The columns a lap has something for. */
function cornerColumns({ refNumber, isRefBest, lacks }: LapView, speed: Unit): Column<Corner>[] {
  const isCompared = refNumber !== null;
  const has = (part: LapPart) => !lacks.includes(part);
  const columns: (Column<Corner> | false)[] = [
    { title: "Corner", isName: true, value: (c) => c.number, cell: (c) => <b className="font-semibold">{c.name}</b> },
    isCompared && { title: "Gap", value: (c) => c.lossS, cell: (c) => <b className={cn("font-semibold", TONE[toneOf(c.lossS)])}>{formatSigned(c.lossS)}</b> },
    { title: `Slowest ${speed.name}`, value: (c) => c.minSpeed, cell: (c) => inUnit(speed, c.minSpeed) },
    isCompared && { title: `${isRefBest ? "Best lap" : `Lap ${refNumber}`} ${speed.name}`, value: (c) => c.refMinSpeed, cell: (c) => <span className="text-best-text">{inUnit(speed, c.refMinSpeed)}</span> },
    has("brake") && { title: "Brakes before", value: (c) => c.brakesBeforeM, cell: (c) => metres(c.brakesBeforeM) },
    has("throttle") && { title: "Full gas after", value: (c) => c.fullThrottleAfterM, cell: (c) => metres(c.fullThrottleAfterM) },
    has("brake") && { title: "Peak brake", value: (c) => c.peakBrake, cell: (c) => `${c.peakBrake} %`, className: "hidden @[400px]:table-cell" },
    has("forces") && { title: "Peak lat. g", value: (c) => c.peakLateralG, cell: (c) => c.peakLateralG.toFixed(1), className: "hidden @[455px]:table-cell" },
  ];
  return columns.filter((c) => c !== false);
}

export function CornersPanel({ className }: { className?: string }) {
  const store = useLapStore();
  const picked = useLapState((s) => s.corner);
  const { speed } = useUnits();
  return (
    <Panel title={PANEL_NAMES.corners} className={className}>
      <DataTable
        columns={cornerColumns(store.lap, speed)}
        rows={store.lap.corners}
        rowKey={(c) => c.number}
        sort={store.lap.refNumber === null ? { by: "Corner", descending: false } : { by: "Gap", descending: true }}
        isPicked={(c) => c.number === picked}
        onPick={(c) => store.pick(c.number)}
        pickLabel={(c) => `Show ${c.name}`}
      />
    </Panel>
  );
}

const brakingColumns = (speed: Unit): Column<BrakingZone>[] => [
  { title: "Starts at", isName: true, value: (z) => z.fromM, cell: (z) => <b className="font-semibold">{formatMetres(z.fromM)}</b> },
  { title: "Length", value: (z) => z.lengthM, cell: (z) => `${z.lengthM} m` },
  { title: `From ${speed.name}`, value: (z) => z.fromSpeed, cell: (z) => inUnit(speed, z.fromSpeed) },
  { title: `To ${speed.name}`, value: (z) => z.toSpeed, cell: (z) => inUnit(speed, z.toSpeed) },
  { title: "Peak", value: (z) => z.peakBrake, cell: (z) => `${z.peakBrake} %` },
  { title: "Peak g", value: (z) => z.peakG, cell: (z) => z.peakG.toFixed(1) },
];

export function BrakingPanel({ className }: { className?: string }) {
  const store = useLapStore();
  const { speed } = useUnits();
  if (store.lap.lacks.includes("brake")) {
    return (
      <Panel title={PANEL_NAMES.braking} className={className}>
        <PanelNote>{missing(store.lap, "brake")}</PanelNote>
      </Panel>
    );
  }
  return (
    <Panel title={PANEL_NAMES.braking} className={className}>
      <DataTable
        columns={brakingColumns(speed)}
        rows={store.lap.zones}
        rowKey={(z) => z.fromM}
        sort={{ by: "Starts at", descending: false }}
        onPick={(z) => store.moveTo(z.fromM)}
        pickLabel={(z) => `Go to the braking at ${formatMetres(z.fromM)}`}
      />
    </Panel>
  );
}

/** What the lap table can do where there are more laps to open. */
export interface LapActions {
  onRead: (number: number) => void;
  onCompare: (number: number) => void;
}
export const LapActionsContext = createContext<LapActions | null>(null);

export function LapsPanel({ className }: { className?: string }) {
  const { lap } = useLapStore();
  const actions = useContext(LapActionsContext);
  const ref = lap.laps.find((l) => l.isRef);
  const sectors = Math.max(0, ...lap.laps.map((l) => l.sectorsMs.length));
  const best = Array.from({ length: sectors }, (_, i) => Math.min(...lap.laps.flatMap((l) => (l.isValid && l.sectorsMs[i]) || [])));
  const columns: Column<LapRow>[] = [
    { title: "Lap", isName: true, cell: (l) => <b className="font-semibold">{l.number}</b> },
    {
      title: "Time",
      cell: (l) =>
        l.timeMs ? (
          <b className={cn("font-semibold", l.isBest ? "text-best-text" : !l.isValid && "font-medium text-ink-dim")}>{formatLapTime(l.timeMs)}</b>
        ) : (
          <None />
        ),
    },
    ...best.map(
      (quickest, i): Column<LapRow> => ({
        title: `S${i + 1}`,
        cell: (l) => {
          const ms = l.sectorsMs[i];
          return ms ? <span className={cn(ms === quickest && "text-best-text")}>{(ms / 1000).toFixed(3)}</span> : <None />;
        },
        className: "hidden @[330px]:table-cell",
      }),
    ),
    {
      title: "Gap",
      cell: (l) => {
        if (l.isRef) return <span className="text-ink-dim">{l.isBest ? "best" : "compared"}</span>;
        if (!l.timeMs || !ref?.timeMs || l.isPiece) return <span className="text-ink-dim">{l.note ?? null}</span>;
        const gap = (l.timeMs - ref.timeMs) / 1000;
        return <span className={gap > 0 ? "text-lost" : "text-gained"}>{formatSigned(gap, 3)}</span>;
      },
    },
    ...(actions
      ? [
          {
            title: "Against",
            cell: (l: LapRow) => (
              <label onClick={(e) => e.stopPropagation()} className="inline-grid size-7 place-items-center align-middle max-lg:size-9">
                <input
                  type="radio"
                  name="against"
                  aria-label={`Compare with lap ${l.number}`}
                  checked={l.isRef}
                  disabled={!l.timeMs || l.isShown || l.isPiece}
                  onChange={() => actions.onCompare(l.number)}
                  className="size-4 accent-ink"
                />
              </label>
            ),
          },
        ]
      : []),
  ];
  return (
    <Panel title={PANEL_NAMES.laps} className={className}>
      <DataTable
        columns={columns}
        rows={lap.laps}
        rowKey={(l) => l.number}
        isPicked={(l) => l.isShown}
        onPick={actions ? (l) => actions.onRead(l.number) : undefined}
        pickLabel={(l) => `Read lap ${l.number}`}
      />
    </Panel>
  );
}
