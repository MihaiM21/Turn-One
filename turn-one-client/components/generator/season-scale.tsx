"use client";

import { useEffect, useRef } from "react";

import { Select } from "@/components/workbench/select";
import { raceCode } from "@/lib/f1/race-codes";
import { getSessionCode, isTestingEvent, type F1Event, type F1Session } from "@/lib/plots/session-utils";
import type { PlotScope } from "@/lib/plots/types";
import { cn } from "@/lib/utils";

const nameOf = (event: F1Event) => event.official_name || event.name;

const well = "inline-flex flex-none rounded-well bg-[var(--bar-well)] p-0.5 shadow-[var(--bar-well-shadow)]";
const inWell =
  "press reach h-9 rounded-key px-2.5 text-fine font-medium text-ink-mid hover:text-ink aria-pressed:bg-panel-active aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-[var(--key-lit)] lg:h-7";

interface SeasonScaleProps {
  years: string[];
  year: string;
  onYear: (year: string) => void;
  events: F1Event[];
  picked: string;
  onPick: (event: string) => void;
  sessions: F1Session[];
  session: string;
  onSession: (code: string) => void;
  /** A plot of a whole season has no race to pick, one of several seasons not even a year. */
  scope: PlotScope;
}

/** The season as the scale at the top of the app: a mark for every race, and the cursor on the one you picked. */
export function SeasonScale({ years, year, onYear, events, picked, onPick, sessions, session, onSession, scope }: SeasonScaleProps) {
  const now = new Date().getTime();
  const races = events.filter((e) => !isTestingEvent(e) || nameOf(e) === picked);
  const current = events.find((e) => nameOf(e) === picked);
  const run = [...new Map(sessions.filter((s) => !isAhead(s, now)).map((s) => [getSessionCode(s.name, s.type, s.number), s.name]))];

  const scale = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const mark = scale.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (mark && scale.current) scale.current.scrollLeft = mark.offsetLeft - scale.current.clientWidth / 2;
  }, [picked, races.length]);

  if (scope === "career") return <p className="px-edge py-3 text-ink-mid">This one covers several seasons. Pick them below.</p>;
  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-edge pt-3", scope === "season" && "pb-3")}>
        <div role="group" aria-label="Season" className={well}>
          {years.map((y) => (
            <button key={y} type="button" aria-pressed={y === year} onClick={() => onYear(y)} className={inWell}>
              {y}
            </button>
          ))}
        </div>
        <h2 className="min-w-0 truncate font-[family-name:var(--font-barlow-condensed)] text-3xl font-bold leading-none text-ink max-stage:order-last max-stage:w-full">
          {scope === "season" ? `The whole ${year} season` : (current?.name ?? (picked || "Loading the races…"))}
        </h2>
        {scope === "session" ? (
          <>
            <div role="group" aria-label="Session" className={cn(well, "ml-auto max-sm:hidden")}>
              {run.map(([code, name]) => (
                <button key={code} type="button" title={name} aria-label={name} aria-pressed={code === session} onClick={() => onSession(code)} className={inWell}>
                  {code}
                </button>
              ))}
            </div>
            <Select label="Session" hideLabel value={session} options={run.map(([value, label]) => ({ value, label }))} onChange={onSession} className="ml-auto sm:hidden" />
          </>
        ) : null}
      </div>
      {scope === "session" ? (
        <div ref={scale} role="group" aria-label="Race" className="relative mt-2 flex overflow-x-auto px-[calc(var(--spacing-edge)-6px)] pb-1 [scrollbar-width:none]">
          {races.map((event) => {
            const isPicked = nameOf(event) === picked;
            return (
              <button
                key={`${event.key}-${nameOf(event)}`}
                type="button"
                title={event.name}
                aria-label={event.name}
                aria-pressed={isPicked}
                onClick={() => onPick(nameOf(event))}
                className={cn(
                  "group/race relative flex h-12 min-w-9 flex-1 flex-col items-center justify-end pb-1 font-figures text-fine outline-offset-[-2px] transition-colors",
                  isPicked ? "font-semibold text-ink" : "font-medium text-ink-dim hover:text-ink",
                )}
              >
                {/* The marks between two races are the scale's short ones. */}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-1.5 h-2 bg-[linear-gradient(90deg,var(--bar-tick)_1px,transparent_1px)] bg-[length:25%_4px] bg-[position:50%_bottom] bg-repeat-x"
                />
                <span
                  aria-hidden="true"
                  className={cn("absolute left-1/2 -translate-x-1/2", isPicked ? "top-0 h-3.5 w-[3px] bg-crimson" : "top-1 h-2.5 w-px bg-[var(--bar-tick-long)] group-hover/race:bg-ink")}
                />
                {isTestingEvent(event) ? "TST" : raceCode(event.name)}
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
}

function isAhead(session: F1Session, now: number) {
  const raw = (session.start_date ?? session.date ?? session.session_date) as string | undefined;
  return !!raw && new Date(raw).getTime() > now;
}
