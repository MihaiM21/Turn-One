"use client";

import { format } from "date-fns";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { formatLapTime, getLaps, getMySessions, type SimLap, type SimSession } from "@/lib/simracing/api";
import { cn } from "@/lib/utils";

const SHOWN = 12;

/** The newest sessions first. Null while they load, and undefined when they can't be read. */
export function useRecentSessions(): SimSession[] | null | undefined {
  const [sessions, setSessions] = useState<SimSession[] | null | undefined>(null);
  useEffect(() => {
    let isGone = false;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      getMySessions()
        .then((all) => !isGone && setSessions([...all].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).slice(0, SHOWN)))
        // What is already there stays; a new try comes with the next visit to the tab.
        .catch(() => !isGone && setSessions((old) => old ?? undefined));
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => {
      isGone = true;
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return sessions;
}

const sessionHref = (id: string) => `/simracing/sessions/${id}`;
const row = "flex h-[27px] w-full items-center rounded-[3px] text-ink-mid transition-colors hover:bg-panel-raised hover:text-ink aria-[current=page]:bg-panel-active aria-[current=page]:text-ink";

/** Your last sessions with their laps, one click away from every page. */
export function RecentSessions({ sessions }: { sessions: SimSession[] | null | undefined }) {
  const pathname = usePathname();
  const openId = pathname.match(/^\/simracing\/sessions\/([^/]+)/)?.[1];
  if (sessions === null) return null;
  if (sessions === undefined) return <p className="px-2 text-[13px] text-ink-dim">Your sessions didn’t load.</p>;
  if (!sessions.length) {
    return (
      <p className="px-2 text-[13px] text-ink-dim">
        Nothing recorded yet.{" "}
        <Link href="/simracing/sessions/sample" className="font-semibold text-ink-mid underline underline-offset-2 hover:text-ink">
          Look at a sample lap
        </Link>
      </p>
    );
  }
  return (
    <ul>
      {sessions.map((session) => (
        // The one you are on opens by itself.
        <SessionRow key={`${session.id}${session.id === openId ? "-open" : ""}`} session={session} isCurrent={session.id === openId} />
      ))}
    </ul>
  );
}

function SessionRow({ session, isCurrent }: { session: SimSession; isCurrent: boolean }) {
  const [isOpen, setOpen] = useState(isCurrent);
  const [laps, setLaps] = useState<SimLap[] | null>(null);
  const shownLap = Number(useSearchParams().get("lap"));
  const name = session.track || "Unknown track";

  useEffect(() => {
    if (!isOpen || laps) return;
    let isGone = false;
    getLaps(session.id)
      .then((all) => !isGone && setLaps(all))
      .catch(() => !isGone && setLaps([]));
    return () => {
      isGone = true;
    };
  }, [isOpen, laps, session.id]);

  return (
    <li>
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={isOpen}
          aria-label={`Laps at ${name}, ${format(new Date(session.startedAt), "d MMMM")}`}
          onClick={() => setOpen(!isOpen)}
          className="grid h-[27px] w-[22px] flex-none place-items-center rounded-[3px] text-ink-dim hover:text-ink"
        >
          <svg viewBox="0 0 8 8" aria-hidden="true" className={cn("size-2 fill-current transition-transform", isOpen && "rotate-90")}>
            <path d="M2 0l4 4-4 4z" />
          </svg>
        </button>
        <Link href={sessionHref(session.id)} className={cn(row, "min-w-0 justify-between gap-2 pr-2")}>
          <span className="truncate">{name}</span>
          <span className="flex-none text-ink-dim">{format(new Date(session.startedAt), "d MMM")}</span>
        </Link>
      </div>
      {isOpen && laps ? (
        <ul>
          {laps.length ? (
            laps.map((lap) => (
              <li key={lap.id}>
                <Link
                  href={`${sessionHref(session.id)}?lap=${lap.lapNumber}`}
                  aria-current={isCurrent && shownLap === lap.lapNumber ? "page" : undefined}
                  className={cn(row, "justify-between pl-[30px] pr-2")}
                >
                  Lap {lap.lapNumber}
                  <span className={lap.lapTimeMs && lap.lapTimeMs === session.bestLapMs ? "text-best-text" : "text-ink-dim"}>
                    {lap.lapTimeMs ? formatLapTime(lap.lapTimeMs) : "no time"}
                  </span>
                </Link>
              </li>
            ))
          ) : (
            <li className="pl-[30px] text-ink-dim">No laps</li>
          )}
        </ul>
      ) : null}
    </li>
  );
}
