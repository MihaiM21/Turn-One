"use client";

import { format } from "date-fns";
import { useEffect, useState } from "react";

import { useUnits } from "@/hooks/use-units";
import { formatLapTime } from "@/lib/lap/format";
import type { SimSession, SimSessionSummary } from "@/lib/simracing/api";
import { carName } from "@/lib/simracing/names";
import { getSessionValidations, reasonLabel, type LapEligibility } from "@/lib/simracing/leaderboards";
import { withUnit } from "@/lib/units";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { Panel } from "@/components/workbench/panel";

interface SessionPanelProps {
  session: SimSession;
  summary: SimSessionSummary | null;
  /** Something to know about where the distances of this lap come from. */
  note?: string;
}

const lapTime = (ms: number | null | undefined) => (ms ? formatLapTime(ms) : null);

/** The session around the lap: its figures, and which laps count for the leaderboards. */
export function SessionPanel({ session, summary, note }: SessionPanelProps) {
  const [checks, setChecks] = useState<LapEligibility[]>([]);
  const { speed } = useUnits();
  useEffect(() => {
    let isGone = false;
    getSessionValidations(session.id)
      .then((rows) => !isGone && setChecks(rows))
      .catch(() => !isGone && setChecks([]));
    return () => {
      isGone = true;
    };
  }, [session.id]);

  const figures: [name: string, value: string | null][] = [
    ["Driven", format(new Date(session.startedAt), "d MMM yyyy, HH:mm")],
    ["Car", carName(session.carModel) || null],
    ["Laps", summary ? `${summary.totalLaps}, ${summary.validLaps} valid` : String(session.lapCount)],
    ["Best lap", lapTime(summary?.bestLapMs ?? session.bestLapMs)],
    ["Best sectors together", lapTime(summary?.theoreticalBestMs)],
    ["Laps vary by", summary?.consistencyStdDevMs != null ? `${(summary.consistencyStdDevMs / 1000).toFixed(2)} s` : null],
    ["Top speed", summary?.topSpeedKmh ? withUnit(speed, summary.topSpeedKmh) : null],
    ["Fuel for a lap", summary?.averageFuelPerLap ? `${summary.averageFuelPerLap.toFixed(2)} L` : null],
    ["Turn One Link", session.clientVersion?.replace(/^v/, "") || null],
  ];

  return (
    <Panel title={PANEL_NAMES.session} className="flex-1">
      <dl className="px-edge pb-3">
        {figures.map(([name, value]) =>
          value ? (
            <div key={name} className="flex min-h-[2em] items-baseline justify-between gap-4">
              <dt className="text-ink-dim">{name}</dt>
              <dd className="text-right font-figures font-semibold">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {note ? <p className="border-t border-panel-line px-edge py-2.5 text-pretty leading-snug text-ink-mid">{note}</p> : null}
      {checks.length ? (
        <>
          <h4 className="border-t border-panel-line px-edge pb-1 pt-2.5 font-semibold">On the leaderboards</h4>
          <ul className="px-edge pb-3">
            {checks.map((c) => (
              <li key={c.lapId} className="flex min-h-[2em] items-baseline gap-3">
                <span className="w-[3.6em] flex-none text-ink-dim">Lap {c.lapNumber}</span>
                <span className={c.eligible ? "text-ink" : "text-ink-mid"}>{c.eligible ? "Counts" : c.reasons.map(reasonLabel).join(", ")}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Panel>
  );
}
