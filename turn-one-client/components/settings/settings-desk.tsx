"use client";

import type { ReactNode } from "react";

import { Desk } from "@/components/workbench/desk";
import { SETTINGS_LAYOUTS, SETTINGS_PANELS, type LevelId, type SettingsPanelId } from "@/lib/workbench/levels";

import { FocusPanel } from "./focus-panel";
import { LevelPanel } from "./level-panel";
import { PrivacyPanel } from "./privacy-panel";
import { UnitsPanel } from "./units-panel";

const IDS = Object.keys(SETTINGS_PANELS) as SettingsPanelId[];

/** What comes first, how much to show, in which units, and who else sees it. */
export function SettingsDesk({ sketches }: { sketches: Record<LevelId, ReactNode> }) {
  const panel = (id: SettingsPanelId) => ({ node: id === "focus" ? <FocusPanel /> : id === "level" ? <LevelPanel sketches={sketches} /> : id === "units" ? <UnitsPanel /> : <PrivacyPanel /> });
  return <Desk page="settings" ids={IDS} names={SETTINGS_PANELS} layouts={SETTINGS_LAYOUTS} panel={panel} />;
}
