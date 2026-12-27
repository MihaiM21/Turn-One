"use client";

import { useRef, useState } from "react";

import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useIsWide } from "@/hooks/use-is-wide";
import { useNow } from "@/hooks/use-now";
import { CALENDAR, CHECKED_ON, nextSession, roughlyLeft, sessionState, weekendDates, weekendState, whenIs, type RaceWeekend } from "@/lib/f1/calendar";
import { CALENDAR_LAYOUTS, CALENDAR_PANELS, type CalendarPanelId } from "@/lib/workbench/levels";

import { NextPanel } from "./next-panel";
import { TimeLeft } from "./time-left";
import { Timetable } from "./timetable";

const IDS = Object.keys(CALENDAR_PANELS) as CalendarPanelId[];

const lastOf = (w: RaceWeekend) => w.sessions[w.sessions.length - 1];

const columnsAt = (now: Date | null): Column<RaceWeekend>[] => [
  { title: "Round", hideTitle: true, cell: (w) => <span className="text-ink-dim">{w.round ?? "–"}</span> },
  {
    title: "Race",
    isName: true,
    cell: (w) => (
      <>
        {w.grandPrix}
        <span className="ml-2 hidden font-normal text-ink-dim @[640px]:inline">{w.place}</span>
      </>
    ),
  },
  { title: "Sprint", className: "@max-[420px]:hidden", cell: (w) => (w.hasSprint ? <span className="text-ink-mid">Sprint</span> : null) },
  { title: "Dates", cell: weekendDates },
  {
    title: "Race, your time",
    className: "@max-[760px]:hidden",
    cell: (w) => (now && w.round !== null ? whenIs(lastOf(w).startTime) : <None />),
  },
  {
    title: "Left",
    cell: (w) => {
      const state = now && weekendState(w, now);
      return state === "done" ? <span className="text-ink-dim">Done</span> : state === "live" ? "On now" : now ? roughlyLeft(w.sessions[0].startTime, now) : "…";
    },
  },
];

/** The season: what is next, every weekend, and the hours of the one you pick. */
export function CalendarDesk() {
  const [pickedId, setPicked] = useState<string | null>(null);
  const isWide = useIsWide();
  const timetable = useRef<HTMLDivElement>(null);
  // The list counts in minutes at its finest; the seconds are the next panel's.
  const now = useNow(15_000);
  const next = now && nextSession(CALENDAR, now);
  const picked = CALENDAR.find((w) => w.raceId === pickedId) ?? next?.weekend ?? CALENDAR[CALENDAR.length - 1];

  const pick = (w: RaceWeekend) => {
    setPicked(w.raceId);
    // Stacked on a phone, the hours are above the list.
    if (!isWide) timetable.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const panel = (id: CalendarPanelId) => {
    switch (id) {
      case "next":
        return { node: <NextPanel /> };
      case "weekend":
        return {
          node: (
            <div ref={timetable} className="flex min-h-0 flex-1 flex-col max-stage:scroll-mt-[var(--bar)]">
              <WeekendPanel weekend={picked} isNext={picked === next?.weekend} />
            </div>
          ),
        };
      case "season":
        return {
          node: (
            <Panel title={CALENDAR_PANELS.season} className="flex-1">
              <DataTable columns={columnsAt(now)} rows={CALENDAR} rowKey={(w) => w.raceId} isPicked={(w) => w === picked} onPick={pick} pickLabel={(w) => `Timetable of the ${w.grandPrix}`} />
              <PanelNote>As published by Formula 1, read on {new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(CHECKED_ON))}. Times can still change.</PanelNote>
            </Panel>
          ),
        };
    }
  };
  return <Desk page="calendar" ids={IDS} names={CALENDAR_PANELS} layouts={CALENDAR_LAYOUTS} panel={panel} hasLevels={false} />;
}

function WeekendPanel({ weekend, isNext }: { weekend: RaceWeekend; isNext: boolean }) {
  const now = useNow();
  const session = now && isNext ? weekend.sessions.find((s) => sessionState(s, now) !== "done") : undefined;
  const race = lastOf(weekend);
  const isBefore = !now || now < race.startTime;
  return (
    <Panel title={CALENDAR_PANELS.weekend} className="flex-1">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-edge pb-4 pt-0.5">
        <div className="min-w-0">
          <h2 className="text-lead font-semibold leading-tight text-ink">{weekend.grandPrix}</h2>
          <p className="leading-snug text-ink-mid">
            {weekend.circuit === weekend.place ? "" : `${weekend.circuit}, `}
            {weekend.place}, {weekend.country}
          </p>
          <p className="leading-snug text-ink-dim">
            {weekendDates(weekend)}
            {weekend.round === null ? "" : `, round ${weekend.round}`}
            {weekend.hasSprint ? ", with a sprint" : ""}
          </p>
        </div>
        {weekend.round !== null && isBefore ? (
          <div>
            <p className="pb-1 text-ink-dim">To the race</p>
            <TimeLeft to={race.startTime} now={now} />
          </div>
        ) : null}
      </div>
      <Timetable weekend={weekend} now={now} next={session} />
    </Panel>
  );
}
