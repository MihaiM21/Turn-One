"use client";

import { format } from "date-fns";
import Link from "next/link";

import { useShell } from "@/components/shell/shell-context";
import { linkClass } from "@/components/workbench/button";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, toolClass } from "@/components/workbench/panel";
import type { SimSession } from "@/lib/simracing/api";
import { SIMS, simMeta, supportOf, type SimMeta } from "@/lib/simracing/sims";
import { COMPUTERS_PANELS } from "@/lib/workbench/levels";

interface Row {
  sim: SimMeta;
  last: SimSession | undefined;
  sessions: number;
}

/** What Link reads, and when each sim last sent something. */
export function SimsPanel() {
  const { all } = useShell().sessions;
  const rows: Row[] = SIMS.map((sim) => {
    const mine = all?.filter((s) => simMeta(s.source) === sim) ?? [];
    return { sim, last: mine[0], sessions: mine.length };
  });
  const columns: Column<Row>[] = [
    {
      title: "Sim",
      isName: true,
      cell: ({ sim }) => (
        <>
          <b className="font-semibold">{sim.label.replace(" · ", ", ")}</b>
          {supportOf(sim) ? <span className="text-ink-dim"> {supportOf(sim)?.label}</span> : null}
        </>
      ),
    },
    { title: "Runs on", isName: true, cell: ({ sim }) => sim.platforms.join(", "), className: "hidden @[560px]:table-cell" },
    { title: "Sessions", cell: ({ sessions }) => sessions || <None />, className: "hidden @[440px]:table-cell" },
    { title: "Last driven", cell: ({ last }) => (last?.isActive ? <span className="font-semibold text-gained">Now</span> : last ? format(new Date(last.startedAt), "d MMM yyyy") : <None />) },
  ];
  return (
    <Panel
      title={COMPUTERS_PANELS.sims}
      className="flex-1"
      tools={
        <Link href="/simracing/download" className={toolClass}>
          How to set them up
        </Link>
      }
    >
      <DataTable columns={columns} rows={rows} rowKey={({ sim }) => sim.id} />
      <div className="border-t border-panel-line px-edge py-3">
        <p className="max-w-[60ch] text-pretty leading-snug text-ink-mid">
          Open your sim with Link running and it finds it by itself. F1 25 needs one switch first: UDP telemetry on, port 20777.{" "}
          <Link href="/download#help" className={linkClass}>
            Something isn’t working
          </Link>
        </p>
      </div>
    </Panel>
  );
}
