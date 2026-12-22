"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { MaintenanceScreen } from "@/components/dashboard/maintenance-screen";
import { lapHref } from "@/components/lap/session/hrefs";
import { PageHead } from "@/components/shell/page-head";
import { useShell } from "@/components/shell/shell-context";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { usePageMaintenance } from "@/hooks/usePageMaintenance";
import type { Feed } from "@/lib/live/store";
import { carName } from "@/lib/simracing/names";
import { cn } from "@/lib/utils";
import { LIVE_LAYOUTS, LIVE_PANELS, type LivePanelId } from "@/lib/workbench/levels";

import { CarPanel, ThisLapPanel, TyresPanel } from "./figures";
import { GapPanel } from "./gap-panel";
import { InputsPanel } from "./inputs-panel";
import { LiveGripPanel } from "./live-grip-panel";
import { LiveTrackPanel } from "./live-track-panel";
import { LiveContext, tellAboutLap, useLiveFeed, useReference } from "./use-live";

const IDS = Object.keys(LIVE_PANELS) as LivePanelId[];

const link = "font-semibold text-ink underline underline-offset-2 hover:text-white";

/** Your own car while you drive it: a second screen, or a phone next to the wheel. */
export function LiveDesk() {
  const { isDisabled, message, loading } = usePageMaintenance("simracing");
  if (loading) return null;
  return isDisabled ? <MaintenanceScreen slug="simracing" message={message} /> : <Cockpit />;
}

function Cockpit() {
  const { sessions, link: linkStatus } = useShell();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const { store, feed, isOldLink } = useLiveFeed((lap) => {
    setVersion((v) => v + 1);
    tellAboutLap(lap, () => router.push(lapHref(lap.sessionId, { lap: lap.lapNumber, ref: null })));
  });
  const isDriving = feed === "driving";

  // A session that has just begun isn't in the list yet.
  const session = sessions.all?.find((s) => s.isActive) ?? null;
  const { reload } = sessions;
  const asked = useRef(0);
  useEffect(() => {
    if (!isDriving || session || asked.current >= 5) return;
    const again = setInterval(() => {
      asked.current++;
      reload();
    }, 2000);
    return () => clearInterval(again);
  }, [isDriving, session, reload]);
  useKeepAwake(isDriving);

  const { name, hasLooked } = useReference(store, session, version);
  const reference = store.reference();
  const isPaired = linkStatus.kind !== "none";

  const note = isOldLink
    ? "This page needs Turn One Link 1.1 or newer. Update it on your computer, and your laps show up here."
    : feed === "disconnected"
      ? "The live connection dropped. Open the page again."
      : feed === "connecting" || feed === "waiting"
        ? isPaired
          ? "Nothing on track yet. Start your sim with Turn One Link running, and this fills in by itself."
          : "This shows your car while you drive. It needs Turn One Link on your computer."
        : session && hasLooked && !name && !reference
          ? "Drive one full lap. From the next one on, this shows how far off it you are."
          : null;

  const panel = (id: LivePanelId) => {
    switch (id) {
      case "gap":
        return { stacked: note ? undefined : "max-stage:h-[250px]", node: <GapPanel against={name} note={note} /> };
      case "track":
        return {
          stacked: "max-stage:h-[300px]",
          node: reference ? (
            <LiveTrackPanel key={`${reference.name}-${reference.view.lengthM}`} view={reference.view} />
          ) : (
            <Panel title={LIVE_PANELS.track} className="flex-1">
              <PanelNote>
                {isPaired ? (
                  "The circuit is drawn from a lap of yours. It shows up here once there is one."
                ) : (
                  <Link href="/simracing/download" className={link}>
                    Get Turn One Link
                  </Link>
                )}
              </PanelNote>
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

  return (
    <LiveContext value={store}>
      <Desk
        page="live"
        ids={IDS}
        names={LIVE_PANELS}
        layouts={LIVE_LAYOUTS}
        panel={panel}
        isCrowded
        head={
          <div className="flex min-w-0 flex-1 items-center gap-3 max-stage:flex-wrap max-stage:gap-y-0">
            <div className="flex min-w-0 max-stage:w-full">
              <PageHead isTitle />
            </div>
            <Status feed={feed} place={session && (isDriving || feed === "paused") ? [session.track, carName(session.carModel)].filter(Boolean).join(", ") : null} />
          </div>
        }
      />
    </LiveContext>
  );
}

const WORDS: Record<Feed, string> = { connecting: "Connecting", waiting: "Waiting for your car", driving: "Live", paused: "Paused", disconnected: "Not connected" };

function Status({ feed, place }: { feed: Feed; place: string | null }) {
  return (
    <p role="status" className="flex min-w-0 items-center gap-2 text-ink-mid max-stage:px-3 max-stage:pb-2.5">
      <span aria-hidden="true" className={cn("size-[7px] flex-none rounded-full", feed === "driving" ? "bg-gained" : feed === "disconnected" ? "bg-crimson" : "bg-ink-dim")} />
      <span className="flex-none font-semibold text-ink">{WORDS[feed]}</span>
      {place ? <span className="truncate">{place}</span> : null}
    </p>
  );
}

/** A phone next to the wheel shouldn't go dark in the middle of a lap. */
function useKeepAwake(isOn: boolean) {
  useEffect(() => {
    if (!isOn || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let isGone = false;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (got) => {
          if (isGone) void got.release();
          else lock = got;
        },
        () => {
          // Not allowed, such as on a low battery: the screen does what it always does.
        },
      );
    };
    hold();
    // The browser lets go of it when the tab is hidden.
    document.addEventListener("visibilitychange", hold);
    return () => {
      isGone = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [isOn]);
}
