"use client";

import { format } from "date-fns";
import Link from "next/link";
import { useEffect, useState } from "react";

import { mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { f1_2026_races } from "@/lib/constants/f1_races";
import { countdown, nextSession, sessionState, type SessionState } from "@/lib/games/calendar";
import { cn } from "@/lib/utils";
import { WEEK_PANELS } from "@/lib/workbench/levels";

const STATE: Record<SessionState, string> = { done: "Done", live: "Running now", ahead: "To come" };

export function NextRacePanel() {
  // The server's clock isn't the driver's: the time is only read in the browser.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const next = now && nextSession(f1_2026_races, now);
  if (!now || !next) {
    return (
      <Panel title={WEEK_PANELS.next} className="flex-1">
        <PanelNote>{now ? "There is no race on our calendar right now." : "Loading the calendar…"}</PanelNote>
      </Panel>
    );
  }

  const { weekend, session } = next;
  const isLive = sessionState(session, now) === "live";
  return (
    <Panel title={WEEK_PANELS.next} className="flex-1">
      <div className="px-edge pb-3.5 pt-1">
        <h2 className="text-figure font-semibold leading-tight">{weekend.grandPrix}</h2>
        <p className="text-ink-mid">
          {weekend.circuit}, {weekend.country}
        </p>
        <p className="mt-3 text-ink-dim">
          {session.name} {isLive ? "ends" : "starts"} in
        </p>
        <p className="font-figures text-figure font-semibold leading-tight">{countdown(isLive ? session.endTime : session.startTime, now)}</p>
      </div>
      <table className="w-full border-collapse font-figures">
        <thead>
          <tr className="text-note text-ink-dim">
            <th scope="col" className="pb-1.5 pl-edge text-left font-medium">
              Session
            </th>
            <th scope="col" className="pb-1.5 pr-2.5 text-right font-medium">
              Your time
            </th>
            <th scope="col" className="pb-1.5 pr-edge text-right font-medium">
              <span className="sr-only">State</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {weekend.sessions.map((s) => {
            const state = sessionState(s, now);
            return (
              <tr key={s.name} className={cn(state === "done" && "text-ink-dim", s === session && "bg-panel-raised")}>
                <th scope="row" className="h-[var(--row,32px)] border-t border-panel-line pl-edge pr-2.5 text-left font-semibold">
                  {s.name}
                </th>
                <td className="border-t border-panel-line pr-2.5 text-right">{format(s.startTime, "EEE d MMM, HH:mm")}</td>
                <td className="whitespace-nowrap border-t border-panel-line pr-edge text-right">{s === session && state === "ahead" ? "Next" : STATE[state]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="border-t border-panel-line px-edge py-3">
        <Link href="/games?tab=predictions" className={mainButtonClass}>
          Predict a race
        </Link>
      </div>
    </Panel>
  );
}
