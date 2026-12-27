"use client";

import { motionPaused, rigMode } from "@/lib/rig/controls";
import { cn } from "@/lib/utils";

import { useStore } from "./use-store";

/** Stops everything that moves by itself. Scrolling still changes the picture. */
export function PauseMotion({ className }: { className?: string }) {
  const paused = useStore(motionPaused);
  const mode = useStore(rigMode);
  if (mode !== "live") return null;
  return (
    <button type="button" onClick={() => motionPaused.set(!paused)} className={cn("min-h-11 lg:min-h-6", className)}>
      {paused ? "Resume motion" : "Pause motion"}
    </button>
  );
}
