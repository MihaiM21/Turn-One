"use client";

import { Desk } from "@/components/workbench/desk";
import { COMPUTERS_LAYOUTS, COMPUTERS_PANELS, type ComputersPanelId } from "@/lib/workbench/levels";

import { ComputersPanel } from "./computers-panel";
import { SimsPanel } from "./sims-panel";

const IDS = Object.keys(COMPUTERS_PANELS) as ComputersPanelId[];
/** Where Turn One Link is signed in, and what it listens to. */
export function ComputersDesk({ code }: { code: string }) {
  const panel = (id: ComputersPanelId) => ({ node: id === "computers" ? <ComputersPanel given={code} /> : <SimsPanel /> });
  return <Desk page="computers" ids={IDS} names={COMPUTERS_PANELS} layouts={COMPUTERS_LAYOUTS} panel={panel} />;
}
