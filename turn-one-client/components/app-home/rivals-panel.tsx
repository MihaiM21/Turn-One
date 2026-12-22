"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { formatLapTime } from "@/lib/lap/format";
import { getPersonalBests, type PersonalBest } from "@/lib/simracing/leaderboards";
import { carName } from "@/lib/simracing/names";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { matchesSimFilter } from "@/lib/simracing/sims";
import { HOME_PANELS } from "@/lib/workbench/levels";

const COLUMNS: Column<PersonalBest>[] = [
  { title: "Track", isName: true, value: (p) => p.trackName, cell: (p) => <b className="font-semibold">{p.trackName}</b> },
  { title: "Car", isName: true, value: (p) => carName(p.carName), cell: (p) => carName(p.carName), className: "hidden max-w-[180px] truncate @[560px]:table-cell" },
  { title: "Your best", isLowFirst: true, value: (p) => p.lapTimeMs, cell: (p) => formatLapTime(p.lapTimeMs), className: "hidden @[430px]:table-cell" },
  { title: "Rank", isLowFirst: true, value: (p) => p.rank, cell: (p) => `${p.rank} of ${p.total}` },
  { title: "Driver ahead", isName: true, cell: (p) => p.aheadDriver ?? <span className="text-ink-dim">{p.rank === 1 ? "You lead" : "–"}</span>, className: "max-w-[160px] truncate pl-3" },
  { title: "Gap", isLowFirst: true, value: (p) => p.aheadByMs ?? null, cell: (p) => (p.aheadByMs == null ? null : <b className="font-semibold">{(p.aheadByMs / 1000).toFixed(3)} s</b>) },
];

/** Who is just in front of you on every board you are on, the closest first. */
export function RivalsPanel() {
  const { user } = useAuth();
  const { filter } = useSimFilter();
  const [bests, setBests] = useState<PersonalBest[] | null | undefined>(null);
  const name = user?.username;
  useEffect(() => {
    if (!name) return;
    let isGone = false;
    getPersonalBests(name)
      .then((all) => !isGone && setBests(all))
      .catch(() => !isGone && setBests(undefined));
    return () => {
      isGone = true;
    };
  }, [name]);
  const shown = useMemo(() => (bests ?? []).filter((p) => matchesSimFilter(p.source, filter)), [bests, filter]);

  return (
    <Panel
      title={HOME_PANELS.rivals}
      className="flex-1"
      tools={
        <Link href="/simracing/leaderboards" className={toolClass}>
          Leaderboards
        </Link>
      }
    >
      {bests === null ? (
        <PanelNote>Loading your ranks…</PanelNote>
      ) : bests === undefined ? (
        <PanelNote>Your ranks didn’t load. Open the page again in a minute.</PanelNote>
      ) : shown.length ? (
        <DataTable columns={COLUMNS} rows={shown} rowKey={(p) => p.lapId} sort={{ by: "Gap", descending: false }} />
      ) : (
        <PanelNote>You’re not on a leaderboard yet. A valid lap from start to finish puts you on one by itself.</PanelNote>
      )}
    </Panel>
  );
}
