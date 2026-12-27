import { atTrack, sessionState, whenIs, type RaceWeekend, type Session, type SessionState } from "@/lib/f1/calendar";
import { cn } from "@/lib/utils";

const STATE: Record<SessionState, string> = { done: "Done", live: "On now", ahead: "" };

/** A weekend session by session, in your time and in the circuit's. `next` is the one to look at. */
export function Timetable({ weekend, now, next }: { weekend: RaceWeekend; now: Date | null; next?: Session }) {
  return (
    <table className="w-full border-collapse font-figures">
      <thead>
        <tr className="text-note text-ink-dim">
          <th scope="col" className="pb-1.5 pl-edge text-left font-medium">
            Session
          </th>
          <th scope="col" className="pb-1.5 pr-2.5 text-right font-medium">
            Your time
          </th>
          <th scope="col" className="pb-1.5 pr-2.5 text-right font-medium">
            At the track
          </th>
          <th scope="col" className="w-px pb-1.5 pr-edge text-right font-medium">
            <span className="sr-only">State</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {weekend.sessions.map((s) => {
          const state = now ? sessionState(s, now) : "ahead";
          return (
            <tr key={s.name} className={cn(state === "done" && "text-ink-dim", s === next && "bg-panel-raised")}>
              <th scope="row" className="h-[var(--row,32px)] border-t border-panel-line pl-edge pr-2.5 text-left font-semibold">
                {s.name}
              </th>
              <td className="whitespace-nowrap border-t border-panel-line pr-2.5 text-right">{now ? whenIs(s.startTime) : "…"}</td>
              <td className="whitespace-nowrap border-t border-panel-line pr-2.5 text-right text-ink-mid">{now ? atTrack(s.startTime, weekend.timeZone) : whenIs(s.startTime, weekend.timeZone)}</td>
              <td className="whitespace-nowrap border-t border-panel-line pr-edge text-right">{s === next && state === "ahead" ? "Next" : STATE[state]}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
