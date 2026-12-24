"use client";

import Link from "next/link";

import { lapHref } from "@/components/lap/session/hrefs";
import type { Pair, SessionData } from "@/components/lap/session/use-session";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { formatLapTime } from "@/lib/lap/format";
import type { LapView } from "@/lib/lap/view";
import { firstToLook } from "@/lib/lap/words";
import { withUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { HOME_PANELS } from "@/lib/workbench/levels";

const button = "flex h-10 items-center rounded-[3px] px-3 text-sm font-semibold transition-colors lg:h-[30px]";

interface LastSessionPanelProps {
  data: SessionData;
  picked: { lap: number; ref: number | null } | null;
  pair: Pair | null;
  view: LapView | null;
}

/** The session you are in or the last one you drove, and the one thing to look at in it. */
export function LastSessionPanel({ data, picked, pair, view }: LastSessionPanelProps) {
  const { session, summary, status } = data;
  const { speed } = useUnits();
  if (!session) {
    return (
      <Panel title={HOME_PANELS.last} className="flex-1">
        <PanelNote>{status === "loading" ? "Loading your last session…" : status === "unreachable" ? "Your last session didn’t load. Open the page again in a minute." : "No sessions in this sim yet."}</PanelNote>
      </Panel>
    );
  }
  const bestMs = summary?.bestLapMs || session.bestLapMs;
  const topSpeed = summary?.topSpeedKmh;
  const figures: [name: string, value: string, className?: string][] = [
    ["Track", session.track || "Unknown"],
    ["Best lap", bestMs ? formatLapTime(bestMs) : "–", "text-best-text"],
    ["Laps", String(summary?.totalLaps ?? session.lapCount)],
    ...(topSpeed ? [["Top speed", withUnit(speed, topSpeed)] as [string, string]] : []),
  ];
  const look = view ? firstToLook(view) : null;
  const corner = view?.corners.find((c) => c.number === look?.corner);
  return (
    <Panel title={session.isActive ? "On track now" : HOME_PANELS.last} className="flex-1">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-x-4.5 gap-y-3 px-3 pb-3.5 pt-1">
        {figures.map(([name, value, className]) => (
          <div key={name}>
            <dt className="text-ink-dim">{name}</dt>
            <dd className={cn("font-figures text-[1.42em] font-semibold leading-tight", className)}>{value}</dd>
          </div>
        ))}
      </dl>
      {look ? (
        <p className="px-3 pb-3 text-pretty text-[1.07em] leading-snug text-ink-mid">
          <strong className="font-semibold text-ink">{look.lead}</strong> {look.rest}
        </p>
      ) : picked && pair ? (
        <p className="px-3 pb-3 text-[1.07em] leading-snug text-ink-mid">There is nothing to draw for lap {picked.lap} yet.</p>
      ) : null}
      <div className="flex flex-wrap gap-1.5 px-3 pb-3.5">
        {session.isActive ? (
          <Link href="/simracing/live" className={`${button} bg-ink text-black hover:bg-white`}>
            Open the live cockpit
          </Link>
        ) : null}
        {corner ? (
          <Link href={lapHref(session.id, picked, corner.apexM)} className={cn(button, session.isActive ? "bg-panel-raised hover:bg-panel-active" : "bg-ink text-black hover:bg-white")}>
            Open {corner.name}
          </Link>
        ) : null}
        {picked ? (
          <Link href={lapHref(session.id, picked)} className={cn(button, corner || session.isActive ? "bg-panel-raised hover:bg-panel-active" : "bg-ink text-black hover:bg-white")}>
            Open lap {picked.lap}
          </Link>
        ) : null}
      </div>
    </Panel>
  );
}
