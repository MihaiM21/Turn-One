"use client";

import Link from "next/link";

import { analysisHref, lapHref } from "@/components/lap/session/hrefs";
import { LapMenu, removeSession, startReprocess } from "@/components/lap/session/lap-menu";
import type { SessionData } from "@/components/lap/session/use-session";
import { useShell } from "@/components/shell/shell-context";
import { mainButtonClass } from "@/components/workbench/button";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAuth } from "@/components/auth/auth-provider";
import { formatLapTime, formatSigned } from "@/lib/lap/format";
import type { LapRow } from "@/lib/lap/view";
import { cn } from "@/lib/utils";
import { LAPS_PANELS } from "@/lib/workbench/levels";

interface SessionLapsPanelProps {
  data: SessionData;
  rows: LapRow[];
  picked: { lap: number; ref: number | null } | null;
  onRead: (lap: number) => void;
  onCompare: (lap: number) => void;
}

/** The laps of the session picked beside it: which one to read, and which one to put it against. */
export function SessionLapsPanel({ data, rows, picked, onRead, onCompare }: SessionLapsPanelProps) {
  const { sessions } = useShell();
  const { user } = useAuth();
  const { session, laps, summary, status, refresh, setSession } = data;
  const best = rows.find((r) => r.isBest);
  const sectors = Math.max(0, ...rows.map((r) => r.sectorsMs.length));
  const quickest = Array.from({ length: sectors }, (_, i) => Math.min(...rows.flatMap((r) => (r.isValid && r.sectorsMs[i]) || [])));

  const radio = (name: string, isOn: (r: LapRow) => boolean, isOff: (r: LapRow) => boolean, label: string, change: (lap: number) => void) =>
    function Radio(r: LapRow) {
      return (
        <label onClick={(e) => e.stopPropagation()} className="inline-grid size-7 place-items-center align-middle max-lg:size-9">
          <input
            type="radio"
            name={name}
            aria-label={`${label} lap ${r.number}`}
            checked={isOn(r)}
            disabled={isOff(r)}
            onChange={() => change(r.number)}
            className="size-4 accent-ink"
          />
        </label>
      );
    };
  const columns: Column<LapRow>[] = [
    { title: "Lap", isName: true, cell: (r) => <b className="font-semibold">{r.number}</b> },
    {
      title: "Time",
      cell: (r) => (r.timeMs ? <b className={cn("font-semibold", r.isBest ? "text-best-text" : !r.isValid && "font-medium text-ink-dim")}>{formatLapTime(r.timeMs)}</b> : <None />),
    },
    ...quickest.map(
      (ms, i): Column<LapRow> => ({
        title: `S${i + 1}`,
        cell: (r) => (r.sectorsMs[i] ? <span className={cn(r.sectorsMs[i] === ms && "text-best-text")}>{(r.sectorsMs[i]! / 1000).toFixed(3)}</span> : <None />),
        className: "hidden @[430px]:table-cell",
      }),
    ),
    {
      title: "Gap",
      cell: (r) => {
        if (r.isBest) return <span className="text-ink-dim">best</span>;
        if (r.note) return <span className="text-ink-dim">{r.note}</span>;
        return r.timeMs && best?.timeMs ? formatSigned((r.timeMs - best.timeMs) / 1000, 3) : <None />;
      },
    },
    { title: "Read", cell: radio("read", (r) => r.isShown, () => false, "Read", onRead) },
    { title: "Against", cell: radio("against", (r) => r.isRef, (r) => !r.timeMs || r.isShown || !!r.isPiece, "Compare with", onCompare) },
  ];

  return (
    <Panel
      title={LAPS_PANELS.laps}
      className="flex-1"
      tools={
        session && picked ? (
          <>
            <Link href={lapHref(session.id, picked)} className={cn(mainButtonClass, "h-9 px-2.5 text-fine lg:h-7")}>
              {picked.ref === null ? "Open the lap" : "Compare"}
            </Link>
            <LapMenu
              isSmall
              session={session}
              summary={summary}
              laps={laps}
              isOwner={session.userId === user?.id}
              analysisHref={analysisHref(session, laps, picked)}
              onSession={setSession}
              onReprocess={async () => {
                if (await startReprocess(session.id)) setTimeout(refresh, 5000);
              }}
              onDelete={async () => {
                if (await removeSession(session.id)) sessions.forget([session.id]);
              }}
            />
          </>
        ) : null
      }
    >
      {status === "loading" ? (
        <PanelNote>Loading the laps…</PanelNote>
      ) : !session ? (
        <PanelNote>{status === "unreachable" ? "The laps didn’t load. Pick the session again." : "Pick a session to see its laps."}</PanelNote>
      ) : rows.length ? (
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.number} isPicked={(r) => r.isShown} onPick={(r) => onRead(r.number)} pickLabel={(r) => `Read lap ${r.number}`} />
      ) : (
        <PanelNote>No laps in this session{session.isActive ? " yet. They show up as you finish them." : "."}</PanelNote>
      )}
    </Panel>
  );
}
