"use client";

import { Desk } from "@/components/workbench/desk";
import { COACH_LAYOUTS, COACH_PANELS, type CoachPanelId } from "@/lib/workbench/levels";

import { AboutPanel } from "./about-panel";
import { ChatPanel } from "./chat-panel";
import { TipsPanel } from "./tips-panel";
import { useCoach } from "./use-coach";

const IDS = Object.keys(COACH_PANELS) as CoachPanelId[];

export function CoachDesk() {
  const coach = useCoach();
  const panel = (id: CoachPanelId) => {
    switch (id) {
      case "about":
        return { node: <AboutPanel coach={coach} /> };
      case "tips":
        return { node: <TipsPanel coach={coach} /> };
      case "chat":
        return { stacked: "max-stage:h-[480px]", node: <ChatPanel coach={coach} /> };
    }
  };
  return <Desk page="coach" ids={IDS} names={COACH_PANELS} layouts={COACH_LAYOUTS} panel={panel} />;
}
