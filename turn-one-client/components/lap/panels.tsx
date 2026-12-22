"use client";

import type { ComponentType } from "react";
import { flushSync } from "react-dom";

import type { LapStore } from "@/lib/lap/store";
import type { LapPanelId, LevelId } from "@/lib/workbench/levels";

import { GripPanel } from "./grip-panel";
import { LossesPanel } from "./losses-panel";
import { BrakingPanel, CornersPanel, LapsPanel } from "./tables";
import { TracesPanel } from "./traces-panel";
import { TrackPanel } from "./track-panel";
import { GearsPanel, PedalsPanel } from "./use-panels";

/** Each panel of a lap, and the height a drawing gets when panels are stacked on a phone. Traces grow with their number. */
export const PANELS: Record<LapPanelId, { panel: ComponentType<{ className?: string }>; stacked?: string }> = {
  losses: { panel: LossesPanel },
  track: { panel: TrackPanel, stacked: "max-stage:h-[300px]" },
  traces: { panel: TracesPanel, stacked: "max-stage:h-(--traces)" },
  corners: { panel: CornersPanel },
  laps: { panel: LapsPanel },
  pedals: { panel: PedalsPanel },
  gears: { panel: GearsPanel },
  grip: { panel: GripPanel, stacked: "max-stage:h-[280px]" },
  braking: { panel: BrakingPanel },
};

export const tracesHeight = (traces: number) => `${270 + traces * 44}px`;

export const TEXT_SIZE: Record<LevelId, string> = { new: "text-[15px]", intermediate: "text-sm", advanced: "text-[13.5px]", expert: "text-[13px]" };

export const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Panels that keep their place glide to it when they are arranged another way. */
export function rearrange(change: () => void) {
  const now = () => flushSync(change);
  if (!document.startViewTransition || isCalm() || document.hidden) return now();
  document.startViewTransition(now);
}

/** Arrow keys walk through the corners and Escape goes back to the whole lap. True when the key was one of them. */
export function steer(store: LapStore, key: string): boolean {
  if (key === "ArrowRight") store.step(1);
  else if (key === "ArrowLeft") store.step(-1);
  else if (key === "Escape" && store.get().corner) store.pick(store.get().corner);
  else return false;
  return true;
}
