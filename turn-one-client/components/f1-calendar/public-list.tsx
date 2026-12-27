"use client";

import { atTrack, CALENDAR, nextSession, roughlyLeft, sessionState, weekendDates, weekendState, whenIs, type RaceWeekend } from "@/lib/f1/calendar";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import { TimeLeft } from "./time-left";

/** The next session with the time running down, on the first screen of the public page. */
export function NextUp() {
  const now = useNow();
  const next = now && nextSession(CALENDAR, now);
  const isOn = !!next && sessionState(next.session, now) === "live";
  if (now && !next) return <p className="over-drawing text-title font-semibold text-bone">The season is over.</p>;
  return (
    <div className="over-drawing">
      <p className="pb-3 text-pretty text-title font-semibold leading-snug text-bone">
        {next ? `${next.weekend.grandPrix}, ${next.session.name.toLowerCase()}` : "The next session"}
        <span className="block font-medium text-bone-mid">{next ? (isOn ? "On now. It ends in" : `${whenIs(next.session.startTime)}, your time`) : " "}</span>
      </p>
      <TimeLeft isLarge to={next ? (isOn ? next.session.endTime : next.session.startTime) : new Date(0)} now={next ? now : null} />
    </div>
  );
}

/** Every weekend on a line, open for its hours. */
export function SeasonList() {
  const now = useNow(15_000);
  const next = now && nextSession(CALENDAR, now);
  return (
    <ol className="border-b border-bone/15">
      {CALENDAR.map((w) => (
        <Weekend key={w.raceId} weekend={w} now={now} isNext={w === next?.weekend} />
      ))}
    </ol>
  );
}

function Weekend({ weekend: w, now, isNext }: { weekend: RaceWeekend; now: Date | null; isNext: boolean }) {
  const state = now && weekendState(w, now);
  return (
    <li className="border-t border-bone/15">
      <details className="group/weekend" name="weekend">
        <summary
          className={cn(
            "grid min-h-14 cursor-pointer list-none grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 hover:bg-bone/5 stage:grid-cols-[2.2rem_minmax(0,1.5fr)_minmax(0,1fr)_8.5rem_7rem_1rem] stage:gap-x-5 [&::-webkit-details-marker]:hidden",
            state === "done" && "opacity-60",
          )}
        >
          <span className="text-right font-figures text-title text-bone-dim">{w.round ?? "–"}</span>
          <span className="min-w-0">
            <span className="font-display block truncate text-2xl leading-none tracking-normal text-bone stage:text-3xl">{w.grandPrix}</span>
            <span className="mt-1 block truncate text-body text-bone-dim stage:hidden">
              {weekendDates(w)}
              {w.hasSprint ? ", sprint" : ""}
            </span>
          </span>
          <span className="truncate text-title text-bone-mid max-stage:hidden">{w.place}</span>
          <span className="font-figures text-title text-bone max-stage:hidden">{weekendDates(w)}</span>
          <span className={cn("whitespace-nowrap text-right font-figures text-title", isNext ? "font-semibold text-bone" : "text-bone-mid")}>
            {state === "done" ? "Done" : state === "live" ? "On now" : now ? roughlyLeft(w.sessions[0].startTime, now) : "…"}
            {w.hasSprint ? <span className="block text-body font-medium text-bone-dim max-stage:hidden">Sprint</span> : null}
          </span>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 fill-none stroke-bone-dim stroke-2 transition-transform group-open/weekend:rotate-90 motion-reduce:transition-none max-stage:hidden">
            <path d="M6 2l6 6-6 6" />
          </svg>
        </summary>
        <div className="pb-7 pt-1 stage:pl-[3.45rem]">
          <p className="pb-3 text-title text-bone-mid">
            {w.circuit}, {w.place}, {w.country}
          </p>
          <table className="w-full max-w-[720px] border-collapse font-figures text-title">
            <thead>
              <tr className="text-body text-bone-dim">
                <th scope="col" className="pb-1.5 text-left font-medium">
                  Session
                </th>
                <th scope="col" className="pb-1.5 text-right font-medium">
                  Your time
                </th>
                <th scope="col" className="pb-1.5 text-right font-medium">
                  At the track
                </th>
              </tr>
            </thead>
            <tbody>
              {w.sessions.map((s) => {
                const isOver = !!now && sessionState(s, now) === "done";
                return (
                  <tr key={s.name} className={cn("*:border-t *:border-bone/10", isOver && "opacity-60")}>
                    <th scope="row" className="h-11 pr-3 text-left font-semibold text-bone">
                      {s.name}
                    </th>
                    <td className="whitespace-nowrap pr-3 text-right text-bone">{now ? whenIs(s.startTime) : "…"}</td>
                    <td className="whitespace-nowrap text-right text-bone-mid">{now ? atTrack(s.startTime, w.timeZone) : whenIs(s.startTime, w.timeZone)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </li>
  );
}
