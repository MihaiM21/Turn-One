"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { buttonClass, linkClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useIsWide } from "@/hooks/use-is-wide";
import { useUnits } from "@/hooks/use-units";
import {
  boardLine,
  changeLap,
  deleteLap,
  formatTime,
  getLap,
  getRawData,
  KIND_WORDS,
  OUTCOME_WORDS,
  problemFigures,
  problemText,
  PROBLEMS,
  rawLine,
  setExcluded,
  undoChange,
  type AdminLap,
  type LapChange,
} from "@/lib/admin/laps";
import { formatMetres } from "@/lib/lap/format";
import { carName } from "@/lib/simracing/names";
import { simMeta } from "@/lib/simracing/sims";
import { withUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { ADMIN_LAPS_PANELS } from "@/lib/workbench/levels";

import { LapForm } from "./lap-form";
import { day } from "./laps-panel";
import { useAnswer } from "@/hooks/use-answer";
import type { Repair } from "./use-repair";

interface LapPanelProps {
  id: string | null;
  /** The row in the table, shown until the lap itself has been read. */
  listed: AdminLap | undefined;
  repair: Repair;
  /** The table above has its rows, so the panel is where it will stay. */
  isListed: boolean;
  /** From the newest count of problems. */
  isRawReachable: boolean | undefined;
  onChanged: () => void;
  onDeleted: () => void;
}

export function LapPanel({ id, listed, repair, isListed, isRawReachable, onChanged, onDeleted }: LapPanelProps) {
  // Read again when a repair ends.
  const stamp = repair.job?.finishedAt ?? "";
  const lap = useAnswer(id && `${id} ${stamp}`, () => getLap(id!));
  const raw = useAnswer(id && `${id} ${stamp} ${isRawReachable}`, () => getRawData(id!));
  const shown = lap.data ?? listed;
  const isWide = useIsWide();
  const top = useRef<HTMLDivElement>(null);
  // On a phone the panel is far below the row that was picked.
  useEffect(() => {
    if (!isWide && id && isListed) top.current?.scrollIntoView({ block: "start" });
  }, [id, isWide, isListed]);

  return (
    <Panel title={ADMIN_LAPS_PANELS.lap} className="flex-1">
      <div ref={top} className="scroll-mt-24">
        {!id ? (
          <PanelNote>Pick a lap to see what is wrong with it and repair it.</PanelNote>
        ) : !shown ? (
          <PanelNote>{lap.error ? problemText(lap.error, "There is no lap here. It may have been deleted.") : "Loading the lap…"}</PanelNote>
        ) : (
          <Details
            lap={shown}
            raw={raw.error ? undefined : raw.isStale && !raw.data ? null : raw.data}
            repair={repair}
            onPut={(next) => {
              lap.put(next);
              onChanged();
            }}
            onDeleted={onDeleted}
          />
        )}
      </div>
    </Panel>
  );
}

interface DetailsProps {
  lap: AdminLap;
  /** Null while it is looked for, undefined when that didn't work. */
  raw: Parameters<typeof rawLine>[0];
  repair: Repair;
  onPut: (lap: AdminLap) => void;
  onDeleted: () => void;
}

function Details({ lap, raw, repair, onPut, onDeleted }: DetailsProps) {
  const { user } = useAuth();
  const { speed } = useUnits();
  const [isEditing, setEditing] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [isWorking, setWorking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !isEditing) editButton.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing]);

  /** The server's reason when it didn't work. */
  const run = async (action: () => Promise<AdminLap>): Promise<string | null> => {
    setWorking(true);
    setRefusal(null);
    try {
      onPut(await action());
      return null;
    } catch (error) {
      return problemText(error);
    } finally {
      setWorking(false);
    }
  };
  const act = (action: () => Promise<AdminLap>) => void run(action).then(setRefusal);

  const save = async (change: LapChange) => {
    const problem = await run(() => changeLap(lap.id, change));
    if (!problem) setEditing(false);
    return problem;
  };

  async function remove() {
    setWorking(true);
    setRefusal(null);
    try {
      await deleteLap(lap.id);
      onDeleted();
    } catch (error) {
      setRefusal(problemText(error, "The lap wasn’t deleted. Try again."));
      setWorking(false);
    }
  }

  const hasProblem = lap.problems.length > 0;
  const noRaw = raw === null ? "Looking for raw data…" : raw?.state === "none" ? "There is no raw data left to rebuild from." : raw?.state === "found" ? null : "Raw data can’t be reached right now.";
  const blocked = repair.isBusy ? "A repair is running." : hasProblem ? null : noRaw;
  const result = repair.job?.state === "done" ? repair.job.results.find((r) => r.lapId === lap.id) : undefined;
  const sectors = lap.sectorsMs.map((s) => (s === null ? "–" : formatTime(s))).join(" · ");
  const facts: [string, React.ReactNode][] = [
    ["Time", lap.lapTimeMs === null ? "No time" : formatTime(lap.lapTimeMs)],
    ["Sectors", sectors],
    ["Valid", lap.isValid ? "Yes" : "No"],
    ["Kind", KIND_WORDS[lap.kind]],
    ["Distance", lap.distanceM === null ? "Unknown" : formatMetres(lap.distanceM)],
    ["Top speed", withUnit(speed, lap.maxSpeedKmh)],
    ["Corners", lap.corners],
    ["Processed", lap.processorVersion === null ? "Not yet" : `By version ${lap.processorVersion}`],
    ["Leaderboard", boardLine(lap)],
    ["Raw data", rawLine(raw)],
  ];

  return (
    <div className="px-edge pb-3">
      <p className="text-lead font-semibold leading-snug text-ink">
        Lap {lap.lapNumber}, {lap.track}
      </p>
      <p className="leading-snug text-ink-mid">
        <Link href={`/simracing/drivers/${encodeURIComponent(lap.driver.username)}`} className={linkClass}>
          {lap.driver.username}
        </Link>
        {" · "}
        {simMeta(lap.sim)?.short ?? lap.sim} · {carName(lap.car)} · {day(lap.recordedAt)}
      </p>
      {/* Somebody else's private session doesn't open for an admin either. */}
      {user?.id === lap.driver.id ? (
        <p className="mt-0.5">
          <Link href={`/simracing/sessions/${lap.sessionId}?lap=${lap.lapNumber}`} className={linkClass}>
            Open the lap
          </Link>
        </p>
      ) : null}

      <div className="mt-2.5">
        {hasProblem ? (
          <ul>
            {lap.problems.map((problem) => {
              const figures = problemFigures(problem, lap, speed);
              return (
                <li key={problem} className="border-t border-panel-line py-1.5 leading-snug">
                  <p className="font-semibold text-ink">{PROBLEMS[problem].sentence}</p>
                  {figures ? <p className="text-ink-mid [overflow-wrap:anywhere]">{figures}</p> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-t border-panel-line py-1.5 text-gained">Nothing is wrong with this lap.</p>
        )}
      </div>
      {result ? (
        <p role="status" className="border-t border-panel-line py-1.5 leading-snug text-ink">
          Last repair: {OUTCOME_WORDS[result.outcome].toLowerCase()}.{result.note ? ` ${result.note}` : ""}
        </p>
      ) : null}

      {isEditing ? (
        <LapForm lap={lap} onSave={save} onCancel={() => setEditing(false)} />
      ) : (
        <>
          <dl className="border-t border-panel-line pt-1.5 font-figures">
            {facts.map(([name, value]) => (
              <div key={name} className="flex gap-3 py-[1px] leading-snug">
                <dt className="w-[7.2em] flex-none text-ink-dim">{name}</dt>
                <dd className="min-w-0 text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          {lap.edit ? (
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 leading-snug text-ink-mid">
              Changed by hand on {day(lap.edit.at)}
              {lap.edit.by ? ` by ${lap.edit.by}` : ""}
              <button type="button" disabled={isWorking} onClick={() => act(() => undoChange(lap.id))} className={linkClass}>
                Undo
              </button>
            </p>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={!!blocked || isWorking}
              aria-describedby={blocked ? "repair-blocked" : undefined}
              onClick={() => {
                setRefusal(null);
                void repair.start({ lapIds: [lap.id], ...(hasProblem ? {} : { rebuild: true }) }).then(setRefusal);
              }}
              className={hasProblem ? mainButtonClass : buttonClass}
            >
              {hasProblem ? "Repair this lap" : "Rebuild from raw data"}
            </button>
            <button ref={editButton} type="button" disabled={isWorking} onClick={() => setEditing(true)} className={buttonClass}>
              Change it by hand
            </button>
            <button type="button" disabled={isWorking} onClick={() => act(() => setExcluded(lap.id, !lap.isExcluded))} className={buttonClass}>
              {lap.isExcluded ? "Put back on the leaderboards" : "Take off the leaderboards"}
            </button>
          </div>
          {blocked ? (
            <p id="repair-blocked" className="mt-1.5 leading-snug text-ink-dim">
              {blocked}
            </p>
          ) : null}
        </>
      )}
      {refusal ? (
        <p role="alert" className="mt-2 leading-snug text-lost">
          {refusal}
        </p>
      ) : null}
      {isEditing ? null : (
        <button type="button" disabled={isWorking} onClick={() => setAsking(true)} className={cn(linkClass, "mt-4 block font-medium text-ink-dim")}>
          Delete the lap
        </button>
      )}
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Delete lap ${lap.lapNumber} by ${lap.driver.username}?`}
        text="The lap and its telemetry are removed for the driver too. This can’t be undone."
        action="Delete it"
        onConfirm={() => void remove()}
      />
    </div>
  );
}
