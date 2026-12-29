"use client";

import { flushSync } from "react-dom";

import type { LevelId } from "@/lib/workbench/levels";

/** The more there is on screen, the smaller it is written. */
export const TEXT_SIZE: Record<LevelId, string> = { new: "text-body [--row:36px]", intermediate: "text-sm [--row:34px]", advanced: "dense text-fine [--row:30px]", expert: "dense text-fine [--row:28px]" };

export const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Panels that keep their place glide to it when they are arranged another way. */
export function rearrange(change: () => void) {
  const now = () => flushSync(change);
  if (!document.startViewTransition || isCalm() || document.hidden) return now();
  document.startViewTransition(now);
}
