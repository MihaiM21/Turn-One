"use client";

import { format } from "date-fns";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { InBar } from "@/components/shell/shell-context";
import { useIsWide } from "@/hooks/use-is-wide";
import { usePlan } from "@/hooks/use-plan";
import { formatLapTime } from "@/lib/lap/format";
import { viewSessionLap, type SessionLap as LapWithTelemetry } from "@/lib/lap/from-telemetry";
import { bestLap, lapRows, pickLaps } from "@/lib/lap/pick";
import type { TraceAxis } from "@/lib/lap/store";
import type { SimLap } from "@/lib/simracing/api";
import { simMeta } from "@/lib/simracing/sims";

import { LapDesk, LapGap } from "../desk";
import { Select } from "../select";
import { CoachPanel } from "./coach-panel";
import { LapMenu, startReprocess } from "./lap-menu";
import { SessionPanel } from "./session-panel";
import { useLapPair, useSession, type Telemetry } from "./use-session";

const AXIS_KEY = "t1.workbench.axis";
const NO_LAP = -1;

const numberIn = (search: URLSearchParams, key: string): number | null => {
  const value = search.get(key);
  return value !== null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
};

function savedAxis(): TraceAxis {
  try {
    return localStorage.getItem(AXIS_KEY) === "time" ? "time" : "distance";
  } catch {
    return "distance";
  }
}

const nameOf = (lap: SimLap) => `Lap ${lap.lapNumber}, ${lap.lapTimeMs ? formatLapTime(lap.lapTimeMs) : "no time"}`;

/**
 * A lap of yours in the app's tool. The address says which two laps, where in them and along what
 * (`?lap=3&ref=4&at=1520&x=time`), so a link opens the same view.
 */
export function SessionLap({ id }: { id: string }) {
  const { status, session, laps, summary, refresh, setSession } = useSession(id);
  const { user } = useAuth();
  const { features } = usePlan();
  const pathname = usePathname();
  const search = useSearchParams();
  const isWide = useIsWide();
  const [version, setVersion] = useState(0);
  const [isWorking, setWorking] = useState(false);

  const wanted = { lap: numberIn(search, "lap"), ref: numberIn(search, "ref") };
  const picked = pickLaps(laps, wanted);
  const pair = useLapPair(id, picked?.lap ?? null, picked?.ref ?? null, version);
  const [axis, setAxis] = useState<TraceAxis>(() => (search.get("x") === "time" ? "time" : savedAxis()));

  /** Changes the address in place: going back leaves the lap, and doesn't step through every corner. */
  const go = (change: Record<string, string | number | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(change)) {
      if (value === null) next.delete(key);
      else next.set(key, String(value));
    }
    window.history.replaceState(null, "", `${pathname}?${next}`);
  };
  const read = (lap: number) => go({ lap, ref: lap === picked?.ref ? picked.lap : (picked?.ref ?? null) });
  const compare = (ref: number) => go({ lap: picked?.lap ?? null, ref });
  const chooseAxis = (next: TraceAxis) => {
    setAxis(next);
    go({ x: next === "time" ? "time" : null });
    try {
      localStorage.setItem(AXIS_KEY, next);
    } catch {
      // The address still has it.
    }
  };

  const isOwner = !!session && !!user && session.userId === user.id;
  const sim = simMeta(session?.source)?.short ?? "The sim";
  const view = useMemo(() => {
    if (!pair || !session || typeof pair.telemetry === "string") return null;
    const withTelemetry = (number: number, telemetry: Telemetry | null): LapWithTelemetry | null =>
      telemetry && typeof telemetry !== "string" ? { number, timeMs: laps.find((l) => l.lapNumber === number)?.lapTimeMs || null, telemetry } : null;
    const ref = pair.ref === null ? null : withTelemetry(pair.ref, pair.refTelemetry);
    const best = bestLap(laps);
    const isRefBest = best !== null && best.lapNumber === pair.ref;
    return viewSessionLap(withTelemetry(pair.lap, pair.telemetry)!, ref, {
      track: session.track,
      car: session.carModel || null,
      sim,
      recordedAt: session.startedAt,
      laps: lapRows(laps, { lap: pair.lap, ref: pair.ref }),
      isRefBest,
      whyAlone: pair.ref !== null && !ref ? `There is nothing recorded for lap ${pair.ref} to compare it with.` : undefined,
      refName: isRefBest ? (isOwner ? "your best lap" : "the best lap") : `lap ${pair.ref}`,
    });
  }, [pair, session, laps, sim, isOwner]);

  // Laps finish one by one after the server was asked to work them out again.
  const polls = useRef<ReturnType<typeof setInterval>>(undefined);
  useEffect(() => () => clearInterval(polls.current), []);
  const reprocess = async () => {
    if (isWorking || !(await startReprocess(id))) return;
    setWorking(true);
    let left = 6;
    clearInterval(polls.current);
    polls.current = setInterval(() => {
      refresh();
      setVersion((v) => v + 1);
      if (--left > 0) return;
      clearInterval(polls.current);
      setWorking(false);
    }, 2500);
  };

  if (status === "loading") return <Page>Opening your session…</Page>;
  if (status === "unreachable") return <Page>We couldn’t reach our server. Open the page again in a minute.</Page>;
  if (!session) {
    return (
      <Page>
        There is no session here, or it isn’t yours to see. <ToSessions />
      </Page>
    );
  }

  const byNumber = [...laps].sort((a, b) => a.lapNumber - b.lapNumber);
  const track = session.track || "Unknown track";
  const head = (
    <div className="flex min-w-0 flex-1 items-center gap-2 max-stage:flex-wrap">
      <h1 className="min-w-0 truncate px-1.5 text-[17px] font-semibold text-ink max-stage:flex-1">
        {track}
        <span className="hidden font-medium text-ink-dim min-[1400px]:inline">, {format(new Date(session.startedAt), "d MMM")}</span>
        <span className="sr-only">
          , lap {picked?.lap}
          {picked?.ref ? ` against lap ${picked.ref}` : null}
        </span>
      </h1>
      {session.isActive ? <span className="flex-none font-semibold text-gained">Live</span> : null}
      {view && !isWide ? <LapGap lap={view} /> : null}
      {picked ? (
        <div className="flex min-w-0 flex-none items-center gap-2 max-stage:w-full">
          <Select label="Lap to read" hideLabel value={picked.lap} options={byNumber.map((l) => ({ value: l.lapNumber, label: nameOf(l) }))} onChange={read} className="max-stage:min-w-0 max-stage:flex-1" />
          <span className="flex-none text-ink-dim">against</span>
          <Select
            label="Lap to compare with"
            hideLabel
            value={picked.ref ?? NO_LAP}
            options={[
              ...(picked.ref === null ? [{ value: NO_LAP, label: "No other lap" }] : []),
              ...byNumber.filter((l) => l.lapNumber !== picked.lap).map((l) => ({ value: l.lapNumber, label: nameOf(l) })),
            ]}
            onChange={(ref) => ref !== NO_LAP && compare(ref)}
            className="max-stage:min-w-0 max-stage:flex-1"
          />
        </div>
      ) : null}
      {view && isWide ? <LapGap lap={view} /> : null}
    </div>
  );
  const lapOf = (n: number | null | undefined) => laps.find((l) => l.lapNumber === n);
  const analysis = new URLSearchParams({ track: session.trackProfileId ?? "" });
  const [shown, other] = [lapOf(picked?.lap), lapOf(picked?.ref)];
  if (other ?? shown) analysis.set("ref", (other ?? shown)!.id);
  if (shown) analysis.set("laps", [shown.id, other?.id].filter(Boolean).join(","));
  const menu = (
    <LapMenu
      session={session}
      summary={summary}
      laps={laps}
      isOwner={isOwner}
      analysisHref={`/simracing/analysis?${analysis}`}
      onSession={setSession}
      onReprocess={reprocess}
    />
  );

  if (!view) {
    return (
      <>
        <InBar>
          {isWide ? head : <span className="flex-1" />}
          {menu}
        </InBar>
        <Page head={isWide ? null : head}>
          {!laps.length ? (
            <>
              No laps yet. They show up here as you finish them. <ToSessions />
            </>
          ) : !pair ? (
            "Opening the lap…"
          ) : pair.telemetry === "locked" || (pair.telemetry === "none" && !isOwner && !features.compareOthers) ? (
            <>
              This is another driver’s lap. Opening those is part of Pro.{" "}
              <Link href="/pricing" className={link}>
                See the plans
              </Link>
            </>
          ) : pair.telemetry === "unreachable" ? (
            "The lap didn’t load. Open the page again in a minute."
          ) : (
            <>
              There is nothing to draw for lap {pair.lap} yet.{" "}
              {isWorking ? (
                "We’re working it out now."
              ) : isOwner ? (
                <button type="button" onClick={reprocess} className={link}>
                  Work it out from what Link sent
                </button>
              ) : null}
            </>
          )}
        </Page>
      </>
    );
  }

  const note =
    typeof pair!.telemetry !== "string" && pair!.telemetry.distanceSource === "SpeedIntegrated"
      ? "Distances in this lap are worked out from speed, so they can be a percent or two off."
      : undefined;
  return (
    <LapDesk
      // Another pair of laps, or the same ones worked out again, is another lap to the panels.
      key={`${pair!.lap}-${pair!.ref}-${version}`}
      lap={view}
      head={head}
      menu={menu}
      at={numberIn(search, "at")}
      onAt={(at) => go({ at })}
      axis={axis}
      onAxis={chooseAxis}
      actions={{ onRead: read, onCompare: compare }}
      extras={{
        coach: <CoachPanel sessionId={id} />,
        session: <SessionPanel session={session} summary={summary} note={note} />,
      }}
    />
  );
}

const link = "font-semibold text-ink underline underline-offset-2 hover:text-white";
const ToSessions = () => (
  <Link href="/simracing/sessions" className={link}>
    See your sessions
  </Link>
);

/** The page while there is no lap to show. */
function Page({ head, children }: { head?: ReactNode; children: ReactNode }) {
  return (
    <div data-desk className="flex flex-col bg-panel text-sm font-medium text-ink stage:h-[calc(100dvh-50px)]">
      {head ? <div className="px-2 pb-2.5">{head}</div> : null}
      <p role="status" className="min-h-[60dvh] flex-1 bg-background px-3 py-2.5 text-[15px] leading-snug text-ink-mid">
        {children}
      </p>
    </div>
  );
}
