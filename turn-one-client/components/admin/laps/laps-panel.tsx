"use client";

import { format } from "date-fns";
import { useEffect, useRef, useState } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useIsWide } from "@/hooks/use-is-wide";
import {
  count,
  formatTime,
  PAGE_SIZE,
  problemText,
  PROBLEMS,
  SORTS,
  summaryLine,
  type AdminLap,
  type LapFilters,
  type LapPage,
  type LapSummary,
} from "@/lib/admin/laps";
import { groupThousands } from "@/lib/lap/format";
import { carName } from "@/lib/simracing/names";
import { SIMS, simMeta } from "@/lib/simracing/sims";
import { cn } from "@/lib/utils";
import { ADMIN_LAPS_PANELS } from "@/lib/workbench/levels";

import { RepairLine } from "./repair-line";
import type { useAnswer } from "./use-answer";
import type { Repair } from "./use-repair";

export const day = (at: string) => {
  const date = new Date(at);
  return format(date, date.getFullYear() === new Date().getFullYear() ? "d MMM" : "d MMM yyyy");
};

const COLUMNS: Column<AdminLap>[] = [
  { title: "Driver", isName: true, cell: (l) => <span className="inline-block max-w-[10ch] truncate text-left align-middle font-semibold @[560px]:max-w-[16ch]">{l.driver.username}</span> },
  { title: "Track", isName: true, cell: (l) => <span className="block max-w-[11ch] truncate @[560px]:max-w-[18ch]">{l.track}</span> },
  { title: "Lap", cell: (l) => l.lapNumber, className: "hidden @[480px]:table-cell" },
  { title: "Time", cell: (l) => (l.lapTimeMs === null ? <None /> : <span className={cn(!l.isValid && "text-ink-dim")}>{formatTime(l.lapTimeMs)}</span>) },
  { title: "Sim", isName: true, cell: (l) => simMeta(l.sim)?.short ?? l.sim, className: "hidden @[640px]:table-cell" },
  { title: "Car", isName: true, cell: (l) => <span className="block max-w-[18ch] truncate">{carName(l.car)}</span>, className: "hidden @[900px]:table-cell" },
  { title: "Driven", cell: (l) => day(l.recordedAt), className: "hidden @[720px]:table-cell" },
  { title: "Problems", isName: true, cell: (l) => <Problems lap={l} />, className: "w-full" },
];

/** The first two by name; the rest are counted, and all of them are in the lap's panel. */
function Problems({ lap }: { lap: AdminLap }) {
  if (!lap.problems.length) return lap.edit ? <span className="text-ink-dim">Changed by hand</span> : <None />;
  const names = lap.problems.map((p) => PROBLEMS[p].short);
  return (
    <span title={names.join(", ")} className="whitespace-normal leading-tight">
      <span className="text-lost">{names.slice(0, 2).join(", ")}</span>
      {names.length > 2 ? <span className="text-lost"> +{names.length - 2}</span> : null}
      {lap.edit ? <span className="text-ink-dim"> · Changed by hand</span> : null}
    </span>
  );
}

interface LapsPanelProps {
  filters: LapFilters;
  onFilter: (change: Partial<LapFilters>) => void;
  list: ReturnType<typeof useAnswer<LapPage>>;
  summary: ReturnType<typeof useAnswer<LapSummary>>;
  picked: string | null;
  onPick: (id: string) => void;
  repair: Repair;
}

export function LapsPanel({ filters, onFilter, list, summary, picked, onPick, repair }: LapsPanelProps) {
  const isWide = useIsWide();
  const [isAsking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const known = summary.data;
  const found = list.data;
  const pages = found ? Math.max(1, Math.ceil(found.total / PAGE_SIZE)) : 1;

  // A repair or a deletion can leave the page you were on empty.
  const isPastTheEnd = !!found && !list.isStale && !found.items.length && found.total > 0 && filters.page > 1;
  useEffect(() => {
    if (isPastTheEnd) onFilter({ page: pages });
  });

  const problem = filters.problem;
  const toRepair = !problem || !known ? 0 : problem === "any" ? known.lapsWithProblems : (known.problems.find((p) => p.key === problem)?.count ?? 0);
  const isNarrowed = !!filters.sim || !!filters.search;
  const repairLabel = problem === "any" || isNarrowed ? `Repair all ${groupThousands(toRepair)}` : `Repair these ${groupThousands(toRepair)}`;

  const controls = (
    <>
      <Select
        label="Sim"
        hideLabel
        compact
        value={filters.sim ?? ""}
        options={[{ value: "", label: "All sims" }, ...SIMS.map((s) => ({ value: s.id as string, label: s.short }))]}
        onChange={(sim) => onFilter({ sim: (sim || null) as LapFilters["sim"] })}
      />
      <Search value={filters.search} onSearch={(search) => onFilter({ search })} />
      <Select label="Order" hideLabel compact value={filters.sort} options={[...SORTS]} onChange={(sort) => onFilter({ sort })} />
    </>
  );

  return (
    <Panel title={ADMIN_LAPS_PANELS.laps} className="flex-1" tools={isWide ? controls : undefined}>
      {isWide ? null : <div className="flex flex-wrap gap-1.5 px-3 pb-2">{controls}</div>}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-3 pb-2">
        <div className="min-w-0 flex-1 basis-[240px]">
          {known ? (
            <p className="text-[1.07em] leading-snug text-ink">{summaryLine(known)}</p>
          ) : list.error ? null : (
            <p className="text-ink-mid">{summary.error ? problemText(summary.error, "The count of problems didn’t load.") : "Counting the laps…"}</p>
          )}
          {known && !known.rawData.isReachable ? <p className="mt-0.5 leading-snug text-lost">Raw data can’t be reached right now, so laps can’t be rebuilt.</p> : null}
        </div>
        {toRepair > 0 ? (
          <button type="button" disabled={repair.isBusy} onClick={() => setAsking(true)} className={mainButtonClass}>
            {repairLabel}
          </button>
        ) : null}
      </div>
      {known && (known.lapsWithProblems > 0 || problem) ? (
        <div role="group" aria-label="Which laps" className="flex flex-wrap gap-1 px-3 pb-2.5">
          <Filter isOn={!problem} onClick={() => onFilter({ problem: null })} name="All" />
          <Filter isOn={problem === "any"} onClick={() => onFilter({ problem: "any" })} name="With a problem" number={known.lapsWithProblems} />
          {known.problems
            .filter((p) => p.count > 0 || p.key === problem)
            .map((p) => (
              <Filter key={p.key} isOn={problem === p.key} onClick={() => onFilter({ problem: p.key })} name={PROBLEMS[p.key].short} number={p.count} />
            ))}
        </div>
      ) : null}
      {refusal ? (
        <p role="alert" className="px-3 pb-2 leading-snug text-lost">
          {refusal}
        </p>
      ) : null}
      {repair.job ? <RepairLine job={repair.job} onHide={repair.hide} onPick={onPick} /> : null}

      {list.error ? (
        <div role="alert" className="px-3 pb-3">
          <p className="leading-snug text-lost">{problemText(list.error, "The laps didn’t load.")}</p>
          <button
            type="button"
            onClick={() => {
              list.reload();
              summary.reload();
            }}
            className={cn(buttonClass, "mt-2")}
          >
            Try again
          </button>
        </div>
      ) : null}
      {!found ? (
        list.error ? null : <PanelNote>Loading laps…</PanelNote>
      ) : !found.items.length ? (
        list.isStale || isPastTheEnd ? null : known?.totalLaps === 0 ? null : (
          <div className="px-3 pb-3">
            <p className="text-ink-mid">No lap matches this.</p>
            <button type="button" onClick={() => onFilter({ problem: null, sim: null, search: "" })} className={cn(buttonClass, "mt-2")}>
              Show all laps
            </button>
          </div>
        )
      ) : (
        <div aria-busy={list.isStale} className={cn("transition-opacity motion-reduce:transition-none", list.isStale && "opacity-50")}>
          <DataTable
            columns={COLUMNS}
            rows={found.items}
            rowKey={(l) => l.id}
            isPicked={(l) => l.id === picked}
            onPick={(l) => onPick(l.id)}
            pickLabel={(l) => `Lap ${l.lapNumber} by ${l.driver.username} at ${l.track}`}
          />
          <nav aria-label="Pages of laps" className="flex items-center justify-between gap-3 border-t border-panel-line px-3 py-2">
            <p className="text-ink-dim">
              {groupThousands((found.page - 1) * found.pageSize + 1)}–{groupThousands((found.page - 1) * found.pageSize + found.items.length)} of {groupThousands(found.total)}
            </p>
            {pages > 1 ? (
              <div className="flex gap-1.5">
                <button type="button" disabled={filters.page <= 1} onClick={() => onFilter({ page: filters.page - 1 })} className={buttonClass}>
                  Previous
                </button>
                <button type="button" disabled={filters.page >= pages} onClick={() => onFilter({ page: filters.page + 1 })} className={buttonClass}>
                  Next
                </button>
              </div>
            ) : null}
          </nav>
        </div>
      )}
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Repair ${count(toRepair, "lap")}?`}
        text={`Each lap is rebuilt from its raw data where there is some, and checked again for the leaderboards. A full lap is never made worse. A lap that turns out not to be a full one no longer counts.${isNarrowed ? " This includes laps the sim filter and the search are hiding." : ""}`}
        action="Repair"
        cancel="Not now"
        onConfirm={() => {
          if (!problem) return;
          setRefusal(null);
          void repair.start({ problem }).then(setRefusal);
        }}
      />
    </Panel>
  );
}

function Filter({ isOn, onClick, name, number }: { isOn: boolean; onClick: () => void; name: string; number?: number }) {
  return (
    <button type="button" aria-pressed={isOn} onClick={onClick} className={cn(toolClass, "gap-1.5 text-ink-mid aria-pressed:bg-panel-active aria-pressed:font-semibold")}>
      {name}
      {number === undefined ? null : <span className={number ? "text-ink" : "text-ink-dim"}>{groupThousands(number)}</span>}
    </button>
  );
}

/** Asks a moment after you stop typing. */
function Search({ value, onSearch }: { value: string; onSearch: (search: string) => void }) {
  const [typed, setTyped] = useState(value);
  const [seen, setSeen] = useState(value);
  // The address can change without this field, such as with "Show all laps".
  if (value !== seen) {
    setSeen(value);
    if (value !== typed.trim()) setTyped(value);
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <input
      type="search"
      value={typed}
      onChange={(e) => {
        const next = e.target.value;
        setTyped(next);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => onSearch(next), 300);
      }}
      placeholder="Driver, track or car"
      aria-label="Find a driver, track or car"
      className="h-7 w-[160px] min-w-0 rounded-[3px] bg-panel-raised px-2.5 text-[13px] text-ink placeholder:text-ink-dim max-stage:flex-1 lg:h-6"
    />
  );
}
