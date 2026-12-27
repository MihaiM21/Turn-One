"use client";

import Link from "next/link";

import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { useNow } from "@/hooks/use-now";
import { CALENDAR, nextSession, SEASON, sessionState, whenIs } from "@/lib/f1/calendar";
import { CALENDAR_PANELS } from "@/lib/workbench/levels";

import { TimeLeft } from "./time-left";

/** The session that is on or comes next, and how long is left. */
export function NextPanel({ isShort = false }: { isShort?: boolean }) {
  const now = useNow();
  const next = now && nextSession(CALENDAR, now);
  const isOn = !!next && sessionState(next.session, now) === "live";
  return (
    <Panel
      title={CALENDAR_PANELS.next}
      className="flex-1"
      tools={
        isShort ? (
          <Link href="/schedule" className={toolClass}>
            Calendar
          </Link>
        ) : (
          <a href="/f1-calendar.ics" download className={toolClass}>
            Add to your calendar
          </a>
        )
      }
    >
      {now && !next ? (
        <PanelNote>The {SEASON} season is over. The next calendar goes here once it is out.</PanelNote>
      ) : (
        <div className="px-edge pb-3.5 pt-0.5">
          <h2 className="truncate text-lead font-semibold leading-tight text-ink">{next ? next.weekend.grandPrix : "Reading the calendar…"}</h2>
          <p className="truncate pb-3 leading-snug text-ink-mid">
            {next ? `${next.session.name} ${isOn ? "ends in" : `on ${whenIs(next.session.startTime)}, your time`}` : " "}
          </p>
          <TimeLeft isLarge={!isShort} to={next ? (isOn ? next.session.endTime : next.session.startTime) : new Date(0)} now={next ? now : null} />
        </div>
      )}
    </Panel>
  );
}
