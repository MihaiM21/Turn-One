"use client";

import { Choice, Choices } from "@/components/workbench/choices";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { count } from "@/lib/admin/laps";
import { coinTotals, SEASON, type Prediction, type Race } from "@/lib/admin/predictions";
import { day } from "@/lib/admin/words";
import { groupThousands } from "@/lib/lap/format";
import { ADMIN_PREDICTIONS_PANELS } from "@/lib/workbench/levels";

import { LoadProblem } from "../panel/parts";

const COLUMNS: Column<Race>[] = [
  { title: "Race", isName: true, cell: (r) => <span className="inline-block max-w-[24ch] truncate text-left align-middle font-semibold">{r.name}</span> },
  { title: "Place", isName: true, cell: (r) => <span className="block max-w-[26ch] truncate text-ink-mid">{r.place}</span>, className: "hidden w-full @[640px]:table-cell" },
  { title: "Date", cell: (r) => (r.startsAt ? day(r.startsAt) : <None />) },
  { title: "Waiting", cell: (r) => (r.waiting.length ? groupThousands(r.waiting.length) : <None />) },
];

interface RacesPanelProps {
  races: Race[] | undefined;
  waiting: ReturnType<typeof useAnswer<Prediction[]>>;
  isAll: boolean;
  picked: string | null;
  write: (changes: Record<string, string | null>) => void;
}

export function RacesPanel({ races, waiting, isAll, picked, write }: RacesPanelProps) {
  const all = waiting.data ?? [];
  const toSettle = races?.filter((r) => r.waiting.length) ?? [];
  const shown = isAll ? (races ?? []) : toSettle;
  return (
    <Panel title={ADMIN_PREDICTIONS_PANELS.races} className="flex-1">
      <LoadProblem error={waiting.error} otherwise="The predictions didn’t load." onRetry={waiting.reload} />
      {!races ? (
        waiting.error ? null : <PanelNote>Loading races…</PanelNote>
      ) : (
        <>
          <p className="px-edge pb-2 text-[1.07em] leading-snug text-ink">
            {all.length
              ? `${count(all.length, "prediction")} waiting from ${count(new Set(all.map((p) => p.username)).size, "driver")}, with ${count(coinTotals(all).wagered, "coin")} on them.`
              : `No prediction is waiting in the ${SEASON} season.`}
          </p>
          <Choices label="Which races">
            <Choice isOn={!isAll} onClick={() => write({ show: null })} name="With predictions" number={toSettle.length} />
            <Choice isOn={isAll} onClick={() => write({ show: "all" })} name="Whole calendar" number={races.length} />
          </Choices>
          {shown.length ? (
            <DataTable columns={COLUMNS} rows={shown} rowKey={(r) => r.id} isPicked={(r) => r.id === picked} onPick={(r) => write({ race: r.id })} pickLabel={(r) => `Results of the ${r.name}`} />
          ) : (
            <PanelNote>No race needs results.</PanelNote>
          )}
        </>
      )}
    </Panel>
  );
}
