"use client";

import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { useEffect } from "react";

import { linkClass } from "@/components/workbench/button";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { usePlan } from "@/hooks/use-plan";
import { getLiveSessions, type SimSession } from "@/lib/simracing/api";
import { carName } from "@/lib/simracing/names";
import { SPECTATE_LAYOUTS, SPECTATE_PANELS, type SpectatePanelId } from "@/lib/workbench/levels";

const IDS = Object.keys(SPECTATE_PANELS) as SpectatePanelId[];
const REFRESH_MS = 10_000;

const COLUMNS: Column<SimSession>[] = [
  {
    title: "Driver",
    isName: true,
    value: (s) => s.driverName || s.track,
    cell: (s) => (
      <Link href={`/simracing/spectate/${s.id}`} className={linkClass}>
        {s.driverName || "A driver"}
      </Link>
    ),
  },
  { title: "Track", isName: true, value: (s) => s.track, cell: (s) => s.track },
  { title: "Car", isName: true, className: "@max-[560px]:hidden", value: (s) => carName(s.carModel), cell: (s) => carName(s.carModel) },
  { title: "Laps", value: (s) => s.lapCount, cell: (s) => s.lapCount },
  { title: "Started", className: "@max-[460px]:hidden", value: (s) => +new Date(s.startedAt), cell: (s) => formatDistanceToNow(new Date(s.startedAt), { addSuffix: true }) },
];

/** Who is driving now and lets others watch. */
export function StreamsDesk() {
  return <Desk page="spectate" ids={IDS} names={SPECTATE_PANELS} layouts={SPECTATE_LAYOUTS} panel={() => ({ node: <Streams /> })} />;
}

function Streams() {
  const { atLeast, loading } = usePlan();
  const isIncluded = atLeast("PRO");
  const live = useAnswer(!loading && isIncluded ? "live" : null, getLiveSessions);
  const { reload } = live;
  useEffect(() => {
    if (!isIncluded) return;
    const timer = setInterval(reload, REFRESH_MS);
    return () => clearInterval(timer);
  }, [isIncluded, reload]);

  return (
    <Panel title={SPECTATE_PANELS.streams} className="flex-1">
      {!loading && !isIncluded ? (
        <PanelNote>
          Watching other drivers is part of Pro.{" "}
          <Link href="/pricing" className={linkClass}>
            See the plans
          </Link>
        </PanelNote>
      ) : !live.data ? (
        <PanelNote>{live.error ? "The list didn’t load. It tries again in 10 seconds." : "Loading who is driving…"}</PanelNote>
      ) : !live.data.length ? (
        <PanelNote>Nobody is live right now. To let others watch you, make your session public from its page.</PanelNote>
      ) : (
        <>
          <DataTable columns={COLUMNS} rows={live.data} rowKey={(s) => s.id} />
          <PanelNote>The list updates every 10 seconds.</PanelNote>
        </>
      )}
    </Panel>
  );
}
