"use client";

import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { getMySessions } from "@/lib/simracing/api";
import { SETUP_LAYOUTS, SETUP_PANELS, type SetupPanelId } from "@/lib/workbench/levels";

import { GamesPanel } from "./games-panel";
import { GetPanel } from "./get-panel";
import { NeedsPanel } from "./needs-panel";
import { StepsPanel } from "./steps-panel";

const IDS = Object.keys(SETUP_PANELS) as SetupPanelId[];

/** Getting Turn One Link, and each sim talking to it. */
export function SetupDesk() {
  // Your sessions say whether Link ever connected, in which version, and which sims it has sent.
  const sessions = useAnswer("sessions", getMySessions);
  const panel = (id: SetupPanelId) => {
    switch (id) {
      case "get":
        return { node: <GetPanel sessions={sessions.data} hasFailed={!!sessions.error} /> };
      case "steps":
        return { node: <StepsPanel /> };
      case "needs":
        return { node: <NeedsPanel /> };
      case "games":
        return { node: <GamesPanel sessions={sessions.data} /> };
    }
  };
  return <Desk page="setup" ids={IDS} names={SETUP_PANELS} layouts={SETUP_LAYOUTS} panel={panel} />;
}
