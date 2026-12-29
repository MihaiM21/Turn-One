"use client";

import { useEffect } from "react";

import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { clearAuthIntent } from "@/lib/auth-utils";
import { BETA_LAYOUTS, BETA_PANELS, type BetaPanelId } from "@/lib/workbench/levels";

import { FormPanel } from "./form-panel";

const IDS = Object.keys(BETA_PANELS) as BetaPanelId[];

export function BetaDesk() {
  // Reaching this page is what a "Join the beta" sign-up asked for.
  useEffect(() => clearAuthIntent(), []);
  const panel = (id: BetaPanelId) => ({ node: id === "form" ? <FormPanel /> : <About /> });
  return <Desk page="beta" ids={IDS} names={BETA_PANELS} layouts={BETA_LAYOUTS} panel={panel} />;
}

function About() {
  return (
    <Panel title={BETA_PANELS.about} className="flex-1">
      <PanelNote>Telemetry and coaching for ACC, iRacing and EA SPORTS F1 25 (with the 2026 Season Pack) through Turn One Link.</PanelNote>
      <PanelNote>F1 25 and iRacing have early support: still to be proven on real laps, so drivers of those two help us most.</PanelNote>
      <PanelNote>We’re picking 20–50 drivers for the closed beta starting January 2027.</PanelNote>
      <PanelNote>Free during the beta. No card needed.</PanelNote>
      <PanelNote>Tell us what you drive. It takes a minute, and the decision shows up on this page.</PanelNote>
    </Panel>
  );
}
