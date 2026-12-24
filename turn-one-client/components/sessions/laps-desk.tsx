"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { lapHref } from "@/components/lap/session/hrefs";
import { useShell } from "@/components/shell/shell-context";
import { Desk } from "@/components/workbench/desk";
import { PanelNote } from "@/components/workbench/panel";
import type { SimSession } from "@/lib/simracing/api";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { matchesSimFilter } from "@/lib/simracing/sims";
import { LAPS_LAYOUTS, LAPS_PANELS, type LapsPanelId } from "@/lib/workbench/levels";

import { LapTimesPanel } from "./lap-times-panel";
import { SessionLapsPanel } from "./session-laps-panel";
import { SessionsPanel } from "./sessions-panel";
import { usePickedLaps } from "./use-picked-laps";

const IDS = Object.keys(LAPS_PANELS) as LapsPanelId[];

const link = "font-semibold text-ink underline underline-offset-2 hover:text-white";

/** Where somebody without laps goes from here. */
export const NoSessions = () => (
  <PanelNote>
    Nothing recorded yet. Laps show up here as you drive them with Turn One Link running.{" "}
    <Link href="/simracing/download" className={link}>
      Get Turn One Link
    </Link>{" "}
    or{" "}
    <Link href="/simracing/sessions/sample" className={link}>
      look at a sample lap
    </Link>
    .
  </PanelNote>
);

/** Every session, and the laps of the one you pick. The address keeps which one that is (`?session=`). */
export function LapsDesk() {
  const { all } = useShell().sessions;
  const { filter } = useSimFilter();
  const router = useRouter();
  const pathname = usePathname();
  const asked = useSearchParams().get("session");
  // Until one is picked it is the newest that the filter lets through.
  const current = all?.find((s) => s.id === asked) ?? all?.find((s) => matchesSimFilter(s.source, filter)) ?? null;
  const laps = usePickedLaps(current?.id ?? null);

  const open = (session: SimSession) => {
    // A second time on the same one opens it.
    if (session.id === current?.id) router.push(lapHref(session.id, laps.picked));
    else window.history.replaceState(null, "", `${pathname}?session=${session.id}`);
  };

  const panel = (id: LapsPanelId) => {
    if (id === "sessions") return { node: <SessionsPanel current={current?.id} onOpen={open} verb="Show the laps of" canDelete empty={<NoSessions />} /> };
    if (id === "laps") {
      return { node: <SessionLapsPanel key={current?.id} data={laps.data} rows={laps.rows} picked={laps.picked} onRead={laps.read} onCompare={laps.compare} /> };
    }
    return { stacked: "max-stage:h-[240px]", node: <LapTimesPanel rows={laps.rows} name={current?.track ?? ""} onRead={laps.read} /> };
  };
  return <Desk page="laps" ids={IDS} names={LAPS_PANELS} layouts={LAPS_LAYOUTS} panel={panel} />;
}
