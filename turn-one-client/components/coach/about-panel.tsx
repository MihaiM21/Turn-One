"use client";

import { format } from "date-fns";
import Link from "next/link";

import { linkClass, mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { formatLapTime } from "@/lib/lap/format";
import { carName } from "@/lib/simracing/names";
import { COACH_PANELS } from "@/lib/workbench/levels";

import type { Coach } from "./use-coach";

const wide = "w-full [&>select]:min-w-0 [&>select]:flex-1 [&>select]:truncate";

export function AboutPanel({ coach }: { coach: Coach }) {
  const { sessions, sessionId, lapNumber, laps, best } = coach;
  return (
    <Panel title={COACH_PANELS.about} className="flex-1">
      {sessions.error ? (
        <PanelNote>Your sessions didn’t load. Open the page again in a minute.</PanelNote>
      ) : !sessions.data ? (
        <PanelNote>Loading your sessions…</PanelNote>
      ) : !sessions.data.length ? (
        <>
          <PanelNote>The coach reads your laps. Install Turn One Link, drive a few, then come back.</PanelNote>
          <div className="px-edge pb-3">
            <Link href="/simracing/download" className={mainButtonClass}>
              Get Turn One Link
            </Link>
          </div>
        </>
      ) : (
        <div className="space-y-2 px-edge pb-3">
          <Select
            label="Session"
            value={sessionId}
            options={sessions.data.map((s) => ({ value: s.id, label: `${s.track}, ${carName(s.carModel)}, ${format(new Date(s.startedAt), "d MMM")}` }))}
            onChange={coach.pickSession}
            className={wide}
          />
          {laps.length ? (
            <Select
              label="Lap"
              value={lapNumber ?? ""}
              options={[
                { value: "" as string | number, label: "Whole session" },
                ...laps.map((l) => ({
                  value: l.lapNumber,
                  label: `Lap ${l.lapNumber}${l.lapTimeMs ? `, ${formatLapTime(l.lapTimeMs)}` : ""}${l.isValid ? "" : ", not valid"}${l.lapNumber === best ? ", your best" : ""}`,
                })),
              ]}
              onChange={(value) => coach.pickLap(value === "" ? null : Number(value))}
              className={wide}
            />
          ) : null}
          <p>
            <Link href={`/simracing/sessions/${sessionId}`} className={linkClass}>
              Open the session
            </Link>
          </p>
        </div>
      )}
    </Panel>
  );
}
