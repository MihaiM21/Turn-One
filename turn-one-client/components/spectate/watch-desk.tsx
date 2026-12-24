"use client";

import { useEffect, useState } from "react";

import { CarPanel, ThisLapPanel, TyresPanel } from "@/components/live/figures";
import { GapPanel } from "@/components/live/gap-panel";
import { InputsPanel } from "@/components/live/inputs-panel";
import { LiveGripPanel } from "@/components/live/live-grip-panel";
import { LiveTrackPanel } from "@/components/live/live-track-panel";
import { LiveContext, useLiveFeed, useReference } from "@/components/live/use-live";
import { PageHead } from "@/components/shell/page-head";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { usePlan } from "@/hooks/use-plan";
import type { Feed } from "@/lib/live/store";
import { getSession } from "@/lib/simracing/api";
import { carName } from "@/lib/simracing/names";
import { simTelemetryService, type SimStatic } from "@/lib/simTelemetryService";
import { cn } from "@/lib/utils";
import { LIVE_LAYOUTS, LIVE_PANELS, type LivePanelId } from "@/lib/workbench/levels";

const IDS = Object.keys(LIVE_PANELS) as LivePanelId[];
/** The gap is to their lap, not to one of yours. */
const NAMES = { ...LIVE_PANELS, gap: "Gap to their best" };
const REFRESH_MS = 10_000;

/** Somebody's session while they drive it: the live panels, fed by their car. */
export function WatchDesk({ sessionId }: { sessionId: string }) {
  const { atLeast } = usePlan();
  const { store, feed, isOldLink } = useLiveFeed(() => {}, sessionId);
  const found = useAnswer(sessionId, () => getSession(sessionId));
  const session = found.data ?? null;
  const { reload } = found;
  useEffect(() => {
    const timer = setInterval(reload, REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);
  const { about, viewers } = useAbout(sessionId, feed);

  const { name } = useReference(store, session, session?.lapCount ?? 0, true);
  const reference = store.reference();

  const note = isOldLink
    ? "Their Turn One Link is too old to be watched here."
    : feed === "disconnected"
      ? atLeast("PRO")
        ? "You can’t watch this right now. The session may have stopped being public, or the connection dropped."
        : "Watching other drivers is part of Pro."
      : feed === "connecting" || feed === "waiting"
        ? "Nothing on track yet. This fills in by itself when they drive."
        : !name && !reference
          ? "There is no full lap of theirs to measure against yet."
          : null;

  const panel = (id: LivePanelId) => {
    switch (id) {
      case "gap":
        return { stacked: note ? undefined : "max-stage:h-[250px]", node: <GapPanel title={NAMES.gap} against={name} note={note} /> };
      case "track":
        return {
          stacked: "max-stage:h-[300px]",
          node: reference ? (
            <LiveTrackPanel key={`${reference.name}-${reference.view.lengthM}`} view={reference.view} />
          ) : (
            <Panel title={LIVE_PANELS.track} className="flex-1">
              <PanelNote>The circuit is drawn from a full lap of theirs. It shows up here once there is one.</PanelNote>
            </Panel>
          ),
        };
      case "inputs":
        return { stacked: "max-stage:h-[260px]", node: <InputsPanel /> };
      case "lap":
        return { node: <ThisLapPanel /> };
      case "grip":
        return { stacked: "max-stage:h-[280px]", node: <LiveGripPanel /> };
      case "car":
        return { node: <CarPanel /> };
      case "tyres":
        return { node: <TyresPanel /> };
    }
  };

  const driver = session?.driverName || about?.playerName || "A driver";
  const place = [session?.track || about?.track, carName(session?.carModel || about?.carModel)].filter(Boolean).join(", ");

  return (
    <LiveContext value={store}>
      <Desk
        page="watch"
        ids={IDS}
        names={NAMES}
        layouts={LIVE_LAYOUTS}
        panel={panel}
        isCrowded
        head={
          <div className="flex min-w-0 flex-1 items-center gap-3 max-stage:flex-wrap max-stage:gap-y-0">
            <div className="flex min-w-0 flex-none max-stage:w-full">
              <PageHead isTitle />
            </div>
            <p role="status" className="flex min-w-0 items-center gap-2 text-ink-mid max-stage:px-3 max-stage:pb-2.5">
              <span aria-hidden="true" className={cn("size-[7px] flex-none rounded-full", feed === "driving" ? "bg-gained" : feed === "disconnected" ? "bg-crimson" : "bg-ink-dim")} />
              <span className="flex-none font-semibold text-ink">{WORDS[feed]}</span>
              <span className="truncate">
                {driver}
                {place ? `, ${place}` : ""}
                {viewers === null ? "" : `, ${viewers} watching`}
              </span>
            </p>
          </div>
        }
      />
    </LiveContext>
  );
}

const WORDS: Record<Feed, string> = { connecting: "Connecting", waiting: "Waiting for their car", driving: "Live", paused: "Paused", disconnected: "Not connected" };

/** What the feed says about the driver, and how many are watching. */
function useAbout(sessionId: string, feed: Feed): { about: SimStatic | null; viewers: number | null } {
  const [about, setAbout] = useState<SimStatic | null>(null);
  const [viewers, setViewers] = useState<number | null>(null);
  useEffect(() => {
    const onViewers = (id: string, count: number) => {
      if (id === sessionId) setViewers(count);
    };
    simTelemetryService.onStatic(setAbout);
    simTelemetryService.onViewerCount(onViewers);
    return () => {
      simTelemetryService.offStatic(setAbout);
      simTelemetryService.offViewerCount(onViewers);
    };
  }, [sessionId]);
  // The count was last sent when we joined, which may be before anyone was listening here.
  useEffect(() => {
    if (feed === "connecting" || feed === "disconnected") return;
    let isGone = false;
    void simTelemetryService.getViewerCount(sessionId).then((count) => {
      if (!isGone && count > 0) setViewers(count);
    });
    return () => {
      isGone = true;
    };
  }, [sessionId, feed]);
  return { about, viewers };
}
