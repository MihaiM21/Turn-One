"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { FocusNotice } from "@/components/app-home/focus-notice";
import { linkClass } from "@/components/workbench/button";
import { NextPanel } from "@/components/f1-calendar/next-panel";
import { Desk } from "@/components/workbench/desk";
import { useFocus } from "@/hooks/use-focus";
import { useLatestSession } from "@/hooks/use-latest-session";
import { F1_LAYOUTS, F1_PANELS, type F1PanelId } from "@/lib/workbench/levels";

import { BestLapsPanel, PlotsPanel, ResultPanel, SpeedsPanel, StandingsPanel } from "./panels";

const IDS = Object.keys(F1_PANELS) as F1PanelId[];

/** The last session and what it did to the season. The home page of who comes for Formula 1. */
export function F1Desk({ isHome = false }: { isHome?: boolean }) {
  const latest = useLatestSession();
  const { focus } = useFocus();
  const panel = (id: F1PanelId): { node: ReactNode; stacked?: string } => {
    switch (id) {
      case "next":
        return { node: <NextPanel isShort /> };
      case "result":
        return { node: <ResultPanel latest={latest} /> };
      case "speeds":
        return { node: <SpeedsPanel latest={latest} />, stacked: "max-stage:h-[340px]" };
      case "drivers":
      case "teams":
        return { node: <StandingsPanel latest={latest} of={id} /> };
      case "best":
        return { node: <BestLapsPanel latest={latest} /> };
      case "plots":
        return { node: <PlotsPanel /> };
    }
  };
  const notice = !isHome ? null : focus === null ? (
    <FocusNotice />
  ) : focus === "both" ? (
    <p className="screen mx-[var(--desk-gap)] mt-[var(--desk-gap)] px-edge py-2.5 text-ink-mid">
      Your laps show up here once you record one.{" "}
      <Link href="/simracing/download" className={linkClass}>
        Get Turn One Link
      </Link>
    </p>
  ) : null;
  return <Desk page="f1" ids={IDS} names={F1_PANELS} layouts={F1_LAYOUTS} panel={panel} hasLevels={false} notice={notice} />;
}
