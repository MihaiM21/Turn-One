"use client";

import { useRouter } from "next/navigation";

import { lapHref } from "@/components/lap/session/hrefs";
import { useLapView } from "@/components/lap/session/use-lap-view";
import { LapTimesPanel } from "@/components/sessions/lap-times-panel";
import { NoSessions } from "@/components/sessions/laps-desk";
import { SessionsPanel } from "@/components/sessions/sessions-panel";
import { usePickedLaps } from "@/components/sessions/use-picked-laps";
import { ResultPanel } from "@/components/f1-home/panels";
import { useShell } from "@/components/shell/shell-context";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useFocus } from "@/hooks/use-focus";
import { useLatestSession } from "@/hooks/use-latest-session";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { matchesSimFilter } from "@/lib/simracing/sims";
import { HOME_LAYOUTS, HOME_LAYOUTS_BOTH, HOME_PANELS, type HomePanelId } from "@/lib/workbench/levels";

import { BetaNotice } from "./beta-notice";
import { FirstLap } from "./first-lap";
import { FocusNotice } from "./focus-notice";
import { LastSessionPanel } from "./last-session-panel";
import { LastTrackPanel } from "./last-track-panel";
import { LinkPanel } from "./link-panel";
import { RivalsPanel } from "./rivals-panel";

const IDS = Object.keys(HOME_PANELS) as HomePanelId[];

/** Where you left off: your last session, what to look at in it, and the way to all the others. */
export function HomeDesk() {
  const { all } = useShell().sessions;
  const { filter } = useSimFilter();
  const router = useRouter();
  // The one being driven now comes before a newer one that is over.
  const mine = all?.filter((s) => matchesSimFilter(s.source, filter));
  const last = mine?.find((s) => s.isActive) ?? mine?.[0] ?? null;
  const laps = usePickedLaps(last?.id ?? null);
  const { pair, view } = useLapView(laps.data, laps.picked);

  const { focus } = useFocus();
  const latestF1 = useLatestSession();

  if (all?.length === 0) return <FirstLap />;

  const panel = (id: HomePanelId) => {
    switch (id) {
      case "last":
        return { node: <LastSessionPanel data={all ? laps.data : { ...laps.data, status: all === null ? "loading" : "unreachable" }} picked={laps.picked} pair={pair} view={view} /> };
      case "track":
        return {
          stacked: "max-stage:h-[300px]",
          node:
            view && last ? (
              <LastTrackPanel key={`${last.id}-${view.number}-${view.refNumber}`} sessionId={last.id} view={view} />
            ) : (
              <Panel title={HOME_PANELS.track} className="flex-1">
                <PanelNote>{all !== null && (pair || !last) ? "The circuit shows up here once a lap has been worked out." : "Drawing the circuit…"}</PanelNote>
              </Panel>
            ),
        };
      case "sessions":
        return { node: <SessionsPanel onOpen={(s) => router.push(lapHref(s.id))} verb="Open" empty={<NoSessions />} /> };
      case "rivals":
        return { node: <RivalsPanel /> };
      case "times":
        return {
          stacked: "max-stage:h-[240px]",
          node: <LapTimesPanel rows={laps.rows} name={last?.track ?? ""} onRead={(lap) => last && router.push(lapHref(last.id, { lap, ref: null }))} />,
        };
      case "link":
        return { node: <LinkPanel /> };
      case "f1":
        return { node: <ResultPanel latest={latestF1} isShort /> };
    }
  };
  return <Desk page={focus === "both" ? "home-both" : "home"} ids={IDS} names={HOME_PANELS} layouts={focus === "both" ? HOME_LAYOUTS_BOTH : HOME_LAYOUTS} panel={panel} notice={focus === null ? <FocusNotice /> : <BetaNotice />} />;
}
