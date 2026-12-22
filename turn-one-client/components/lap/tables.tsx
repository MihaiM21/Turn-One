"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

import { toneOf, type Corner } from "@/lib/lap/corners";
import { formatLapTime, formatMetres, formatSigned } from "@/lib/lap/format";
import type { BrakingZone, LapPart, LapRow, LapView } from "@/lib/lap/view";
import { missing } from "@/lib/lap/words";
import { cn } from "@/lib/utils";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { Panel, PanelNote } from "./panel";
import { useLapState, useLapStore } from "./use-lap";

interface Column<Row> {
  title: string;
  /** What to sort by; a column without it can't be sorted. */
  value?: (row: Row) => number | null;
  cell: (row: Row) => ReactNode;
  /** Text at the start of a row is on the left; figures are on the right. */
  isName?: boolean;
  /** Hides the column in a panel narrower than this. */
  className?: string;
}

interface DataTableProps<Row> {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => number;
  sort?: { column: number; descending: boolean };
  isPicked?: (row: Row) => boolean;
  onPick?: (row: Row) => void;
  /** What picking a row does, for the button in its first cell. */
  pickLabel?: (row: Row) => string;
}

const None = () => <span className="text-ink-dim">–</span>;

function DataTable<Row>({ columns, rows, rowKey, sort: initial, isPicked, onPick, pickLabel }: DataTableProps<Row>) {
  const [sort, setSort] = useState(initial);
  const by = sort ? columns[sort.column].value : undefined;
  const sorted = by
    ? [...rows].sort((a, b) => {
        const [x, y] = [by(a), by(b)];
        if (x === null || y === null) return Number(x === null) - Number(y === null);
        return sort!.descending ? y - x : x - y;
      })
    : rows;
  return (
    <table className="w-full border-collapse font-figures">
      <thead>
        <tr>
          {columns.map((column, i) => (
            <th
              key={column.title}
              scope="col"
              aria-sort={sort?.column === i ? (sort.descending ? "descending" : "ascending") : undefined}
              className={cn(
                "sticky top-0 z-1 bg-background pb-1.5 pr-2.5 align-bottom text-[0.94em] font-medium leading-tight text-ink-dim first:pl-3 last:pr-3",
                column.isName ? "text-left" : "text-right",
                column.className,
              )}
            >
              {column.value ? (
                <button
                  type="button"
                  onClick={() => setSort({ column: i, descending: sort?.column === i ? !sort.descending : !column.isName })}
                  className={cn("hover:text-ink", column.isName ? "text-left" : "text-right", sort?.column === i && "text-ink")}
                >
                  {column.title}
                  {sort?.column === i ? <span aria-hidden="true">{sort.descending ? " ▾" : " ▴"}</span> : null}
                </button>
              ) : (
                column.title
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sorted.map((row) => (
          <tr
            key={rowKey(row)}
            onClick={onPick && (() => onPick(row))}
            className={cn(onPick && "cursor-pointer hover:bg-[#151515]", isPicked?.(row) && "bg-[#242424] hover:bg-[#242424]")}
          >
            {columns.map((column, i) => (
              <td
                key={column.title}
                className={cn(
                  "h-[2.15em] whitespace-nowrap border-t border-panel-line pr-2.5 first:pl-3 last:pr-3",
                  column.isName ? "text-left" : "text-right",
                  column.className,
                )}
              >
                {i === 0 && onPick ? (
                  <button
                    type="button"
                    aria-label={pickLabel?.(row)}
                    aria-pressed={isPicked?.(row)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onPick(row);
                    }}
                  >
                    {column.cell(row)}
                  </button>
                ) : (
                  column.cell(row)
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const TONE = { lost: "text-lost", gained: "text-gained", level: "text-ink-dim" } as const;
const metres = (value: number | null) => (value === null ? <None /> : `${value} m`);

/** The columns a lap has something for. */
function cornerColumns({ refNumber, isRefBest, lacks }: LapView): Column<Corner>[] {
  const isCompared = refNumber !== null;
  const has = (part: LapPart) => !lacks.includes(part);
  const columns: (Column<Corner> | false)[] = [
    { title: "Corner", isName: true, value: (c) => c.number, cell: (c) => <b className="font-semibold">{c.name}</b> },
    isCompared && { title: "Gap", value: (c) => c.lossS, cell: (c) => <b className={cn("font-semibold", TONE[toneOf(c.lossS)])}>{formatSigned(c.lossS)}</b> },
    { title: "Slowest km/h", value: (c) => c.minSpeed, cell: (c) => c.minSpeed },
    isCompared && { title: isRefBest ? "Best lap km/h" : `Lap ${refNumber} km/h`, value: (c) => c.refMinSpeed, cell: (c) => <span className="text-best-text">{c.refMinSpeed}</span> },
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
  return (
    <Panel title={PANEL_NAMES.corners} className={className}>
      <DataTable
        columns={cornerColumns(store.lap)}
        rows={store.lap.corners}
        rowKey={(c) => c.number}
        sort={store.lap.refNumber === null ? { column: 0, descending: false } : { column: 1, descending: true }}
        isPicked={(c) => c.number === picked}
        onPick={(c) => store.pick(c.number)}
        pickLabel={(c) => `Show ${c.name}`}
      />
    </Panel>
  );
}

const BRAKING_COLUMNS: Column<BrakingZone>[] = [
  { title: "Starts at", isName: true, value: (z) => z.fromM, cell: (z) => <b className="font-semibold">{formatMetres(z.fromM)}</b> },
  { title: "Length", value: (z) => z.lengthM, cell: (z) => `${z.lengthM} m` },
  { title: "From km/h", value: (z) => z.fromSpeed, cell: (z) => z.fromSpeed },
  { title: "To km/h", value: (z) => z.toSpeed, cell: (z) => z.toSpeed },
  { title: "Peak", value: (z) => z.peakBrake, cell: (z) => `${z.peakBrake} %` },
  { title: "Peak g", value: (z) => z.peakG, cell: (z) => z.peakG.toFixed(1) },
];

export function BrakingPanel({ className }: { className?: string }) {
  const store = useLapStore();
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
        columns={BRAKING_COLUMNS}
        rows={store.lap.zones}
        rowKey={(z) => z.fromM}
        sort={{ column: 0, descending: false }}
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
        if (!l.timeMs || !ref?.timeMs) return <span className="text-ink-dim">{l.note ?? null}</span>;
        const gap = (l.timeMs - ref.timeMs) / 1000;
        return <span className={gap > 0 ? "text-lost" : "text-gained"}>{formatSigned(gap, 3)}</span>;
      },
    },
    ...(actions
      ? [
          {
            title: "Against",
            cell: (l: LapRow) => (
              <input
                type="radio"
                name="against"
                aria-label={`Compare with lap ${l.number}`}
                checked={l.isRef}
                disabled={!l.timeMs || l.isShown}
                onClick={(e) => e.stopPropagation()}
                onChange={() => actions.onCompare(l.number)}
                className="size-4 accent-ink align-middle"
              />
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
