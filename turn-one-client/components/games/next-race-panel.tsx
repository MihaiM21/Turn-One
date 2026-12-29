"use client";

import Link from "next/link";

import { TimeLeft } from "@/components/f1-calendar/time-left";
import { Timetable } from "@/components/f1-calendar/timetable";
import { mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { useNow } from "@/hooks/use-now";
import { CALENDAR, nextSession, sessionState } from "@/lib/f1/calendar";
import { WEEK_PANELS } from "@/lib/workbench/levels";

/** Predictions are about races, so the test before the season is left out here. */
const RACES = CALENDAR.filter((w) => w.round !== null);

export function NextRacePanel() {
  const now = useNow();
  const next = now && nextSession(RACES, now);
  if (!now || !next) {
    return (
      <Panel title={WEEK_PANELS.next} className="flex-1">
        <PanelNote>{now ? "The season is over. There is no race on our calendar right now." : "Loading the calendar…"}</PanelNote>
      </Panel>
    );
  }

  const { weekend, session } = next;
  const isOn = sessionState(session, now) === "live";
  return (
    <Panel
      title={WEEK_PANELS.next}
      className="flex-1"
      tools={
        <Link href="/schedule" className={toolClass}>
          Calendar
        </Link>
      }
    >
      <div className="px-edge pb-4 pt-1">
        <h2 className="text-figure font-semibold leading-tight">{weekend.grandPrix}</h2>
        <p className="text-ink-mid">
          {weekend.circuit}, {weekend.country}
        </p>
        <p className="pb-1.5 pt-3 text-ink-dim">
          {session.name} {isOn ? "ends" : "starts"} in
        </p>
        <TimeLeft to={isOn ? session.endTime : session.startTime} now={now} />
      </div>
      <Timetable weekend={weekend} now={now} next={session} />
      <div className="border-t border-panel-line px-edge py-3">
        <Link href="/games?tab=predictions" className={mainButtonClass}>
          Predict a race
        </Link>
      </div>
    </Panel>
  );
}
