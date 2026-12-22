"use client";

import { useEffect, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { groupThousands } from "@/lib/lap/format";
import { formatPlayTime, getLeaderboards, type SimLeaderboardRow } from "@/lib/simracing/api";
import { withUnit } from "@/lib/units";
import { BOARDS_PANELS } from "@/lib/workbench/levels";

/** Everybody's driving added up, whatever the track. */
export function TotalsPanel() {
  const { user } = useAuth();
  const { speed } = useUnits();
  const [rows, setRows] = useState<SimLeaderboardRow[] | null | undefined>(null);
  useEffect(() => {
    let isGone = false;
    getLeaderboards().then(
      (all) => !isGone && setRows(all),
      () => !isGone && setRows(undefined),
    );
    return () => {
      isGone = true;
    };
  }, []);
  const isMe = (r: SimLeaderboardRow) => r.username === user?.username;
  const columns: Column<SimLeaderboardRow>[] = [
    { title: "Driver", isName: true, value: (r) => r.username, cell: (r) => <b className="font-semibold">{isMe(r) ? "You" : r.username}</b>, className: "max-w-[150px] truncate" },
    { title: "Distance", value: (r) => r.totalDistanceKm, cell: (r) => `${groupThousands(r.totalDistanceKm)} km` },
    { title: "Laps", value: (r) => r.totalLaps, cell: (r) => groupThousands(r.totalLaps) },
    { title: "Time", value: (r) => r.totalPlayTimeSeconds, cell: (r) => formatPlayTime(r.totalPlayTimeSeconds), className: "hidden @[340px]:table-cell" },
    { title: "Top speed", value: (r) => r.highestSpeedKmh, cell: (r) => withUnit(speed, r.highestSpeedKmh), className: "hidden @[430px]:table-cell" },
  ];
  return (
    <Panel title={BOARDS_PANELS.totals} className="flex-1">
      {rows === null ? (
        <PanelNote>Loading…</PanelNote>
      ) : rows === undefined ? (
        <PanelNote>The totals didn’t load. Open the page again in a minute.</PanelNote>
      ) : rows.length ? (
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} sort={{ by: "Distance", descending: true }} isPicked={isMe} />
      ) : (
        <PanelNote>Nobody has driven yet.</PanelNote>
      )}
    </Panel>
  );
}
