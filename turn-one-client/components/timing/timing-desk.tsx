"use client";

import { format } from "date-fns";
import Link from "next/link";

import { MaintenanceScreen } from "@/components/dashboard/maintenance-screen";
import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { usePageMaintenance } from "@/hooks/usePageMaintenance";
import { useTeamData } from "@/hooks/useTeamData";
import type { MappedF1Data } from "@/lib/f1DataMapper";
import { cn } from "@/lib/utils";
import { cutoffOf, EMPTY_WORDS, FLAG_WORD, hasTiming, kindOf, STATUS_WORD } from "@/lib/timing/view";
import { TIMING_LAYOUTS, TIMING_PANELS, type TimingPanelId } from "@/lib/workbench/levels";

import { SessionClock } from "./session-clock";
import { ControlPanel, RadioPanel, WeatherPanel } from "./side-panels";
import { TimingTable } from "./timing-table";
import { TrackPanel } from "./track-panel";
import { useF1Live } from "./use-f1-live";

const IDS = Object.keys(TIMING_PANELS) as TimingPanelId[];

export function TimingDesk() {
  const { isDisabled, message, loading } = usePageMaintenance("live");
  if (loading) return null;
  if (isDisabled) return <MaintenanceScreen slug="live" message={message} />;
  return <Timing />;
}

function Timing() {
  const live = useF1Live();
  const { data, status } = live;
  if (!hasTiming(data)) return <Nothing status={status} onConnect={live.connect} onDisconnect={live.disconnect} />;
  return <Panels live={live} data={data} />;
}

type Live = ReturnType<typeof useF1Live>;

/** Almost always there is nothing to show, so that is one note and not five empty panels. */
function Nothing({ status, onConnect, onDisconnect }: { status: Live["status"]; onConnect: () => void; onDisconnect: () => void }) {
  return (
    <>
      <InBar>
        <PageHead isTitle />
      </InBar>
      <div data-desk className="flex flex-col bg-panel p-[var(--desk-gap)] text-sm font-medium text-ink stage:h-[calc(100dvh-var(--bar))]">
        <Panel title={TIMING_PANELS.timing} className="flex-1">
          <div role={status === "error" ? "alert" : "status"}>
            <PanelNote>{EMPTY_WORDS[status]}</PanelNote>
          </div>
          <div className="flex flex-wrap gap-1.5 px-edge pb-3">
            {status === "connecting" || status === "connected" ? (
              <button type="button" onClick={onDisconnect} className={buttonClass}>
                Disconnect
              </button>
            ) : (
              <button type="button" onClick={onConnect} className={mainButtonClass}>
                {status === "disconnected" ? "Connect" : "Try again"}
              </button>
            )}
            <Link href="/simracing/live" className={buttonClass}>
              Sim racing live
            </Link>
          </div>
        </Panel>
      </div>
    </>
  );
}

function Panels({ live, data }: { live: Live; data: MappedF1Data }) {
  const { status, updatedAt } = live;
  const session = data.sessionInfo;
  const drivers = data.positions ?? [];
  const { teamColors } = useTeamData(session?.year);
  const kind = kindOf(session?.type);
  const flag = data.trackStatus?.flagColor;
  const isConnected = status === "connected";

  const timing = (
    <Panel
      title={TIMING_PANELS.timing}
      className="flex-1"
      tools={
        <>
          <span role="status" className="whitespace-nowrap text-ink-dim">
            {STATUS_WORD[status]}
            {updatedAt ? <span className="hidden @[420px]:inline">, updated {format(updatedAt, "HH:mm:ss")}</span> : null}
          </span>
          {isConnected || status === "connecting" ? (
            <button type="button" onClick={live.disconnect} className={toolClass}>
              Disconnect
            </button>
          ) : (
            <button type="button" onClick={live.connect} className={toolClass}>
              Connect
            </button>
          )}
        </>
      }
    >
      <p className="flex flex-wrap items-baseline gap-x-4 px-edge pb-2 text-ink-mid">
        {session ? (
          <>
            <b className="font-semibold text-ink">
              {session.name}, {session.type}
              {session.qualiSegment ? ` (${session.qualiSegment})` : ""}
            </b>
            <span>{session.status}</span>
            {kind === "race" && session.currentLap && session.totalLaps ? (
              <span>
                Lap {session.currentLap} of {session.totalLaps}
              </span>
            ) : null}
            {kind !== "race" && session.timeRemaining ? (
              <SessionClock
                key={`${session.timeRemaining}${session.clockUtc}`}
                remaining={session.timeRemaining}
                clockUtc={session.clockUtc}
                isRunning={session.status === "Started"}
              />
            ) : null}
          </>
        ) : null}
        {flag ? (
          <span className={cn("font-semibold", flag === "red" ? "text-lost" : flag === "yellow" ? "text-brake" : "text-ink")}>
            {FLAG_WORD[flag] ?? flag}
          </span>
        ) : null}
        {data.trackStatus?.message ? <span>Track: {data.trackStatus.message}</span> : null}
      </p>
      {drivers.length ? (
        <TimingTable drivers={drivers} kind={kind} cutoff={cutoffOf(kind, session?.qualiSegment)} teamColors={teamColors} hasDrs={(session?.year ?? 2026) < 2026} />
      ) : (
        <PanelNote>No cars on the timing screen yet.</PanelNote>
      )}
    </Panel>
  );

  const panel = (id: TimingPanelId) => {
    if (id === "timing") return { node: timing };
    if (id === "track") return { node: <TrackPanel drivers={drivers} session={session} teamColors={teamColors} />, stacked: "max-stage:h-[320px]" };
    if (id === "weather") return { node: <WeatherPanel weather={data.weather} /> };
    if (id === "control") return { node: <ControlPanel messages={data.raceControlMessages} /> };
    return { node: <RadioPanel radio={data.teamRadio} drivers={drivers} path={session?.path} /> };
  };

  return (
    <Desk
      page="timing"
      ids={IDS}
      names={TIMING_PANELS}
      layouts={TIMING_LAYOUTS}
      panel={panel}
      notice={
        isConnected || status === "connecting" ? null : (
          <p className="bg-background px-edge py-2 leading-snug text-ink-mid">{STATUS_WORD[status]}. What you see is the last data we got, not what is happening now.</p>
        )
      }
    />
  );
}
