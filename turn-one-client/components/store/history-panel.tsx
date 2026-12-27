"use client";

import { format } from "date-fns";
import { useState } from "react";

import { Choice, Choices } from "@/components/workbench/choices";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { groupThousands } from "@/lib/lap/format";
import { coinTotals, filterCoins, type CoinFilter } from "@/lib/store";
import { cn } from "@/lib/utils";
import { STORE_PANELS } from "@/lib/workbench/levels";
import type { CoinTransaction } from "@/types/game-types";

const FILTERS: [CoinFilter, string][] = [
  ["spent", "Spent"],
  ["earned", "Earned"],
  ["all", "All"],
];

const COLUMNS: Column<CoinTransaction>[] = [
  { title: "What for", isName: true, value: (t) => t.description, cell: (t) => <b className="font-semibold">{t.description}</b>, className: "max-w-[220px] truncate" },
  { title: "When", value: (t) => new Date(t.createdAt).getTime(), cell: (t) => format(new Date(t.createdAt), "d MMM, HH:mm") },
  { title: "Coins", value: (t) => t.amount, cell: (t) => <span className={cn("font-semibold", t.amount > 0 && "text-gained")}>{`${t.amount > 0 ? "+" : "−"}${groupThousands(Math.abs(t.amount))}`}</span> },
];

export function HistoryPanel({ history }: { history: ReturnType<typeof useAnswer<CoinTransaction[]>> }) {
  const [filter, setFilter] = useState<CoinFilter>("spent");
  const all = history.data;
  const shown = filterCoins(all ?? [], filter);
  const totals = coinTotals(all ?? []);
  return (
    <Panel title={STORE_PANELS.history} className="flex-1">
      {!all ? (
        <PanelNote>{history.error ? "Your coin history didn’t load. Open the page again in a minute." : "Loading your coin history…"}</PanelNote>
      ) : (
        <>
          <Figures
            figures={[
              { name: "Coins earned", value: totals.earned },
              { name: "Coins spent", value: totals.spent },
            ]}
          />
          <Choices label="Which coins">
            {FILTERS.map(([id, name]) => (
              <Choice key={id} name={name} number={filterCoins(all, id).length} isOn={filter === id} onClick={() => setFilter(id)} />
            ))}
          </Choices>
          {shown.length ? (
            <DataTable key={filter} columns={COLUMNS} rows={shown} rowKey={(t) => t.id} sort={{ by: "When", descending: true }} />
          ) : (
            <PanelNote>{filter === "spent" ? "You haven’t spent any coins yet." : "Nothing here yet."}</PanelNote>
          )}
          {all.length === 50 ? <p className="border-t border-panel-line px-edge py-2.5 text-[13px] text-ink-dim">From the last 50.</p> : null}
        </>
      )}
    </Panel>
  );
}
