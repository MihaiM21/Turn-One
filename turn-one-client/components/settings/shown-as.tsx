"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Select } from "@/components/workbench/select";
import { getMyVisibility, setMyVisibility, type LeaderboardVisibility } from "@/lib/simracing/leaderboards";

const SHOWN_AS: { value: LeaderboardVisibility; label: string }[] = [
  { value: "public", label: "My name" },
  { value: "anonymous", label: "Anonymous" },
  { value: "hidden", label: "Not at all" },
];

export interface ShownAsChoice {
  /** Null until the answer is there; without one there is nothing to change. */
  mode: LeaderboardVisibility | null;
  change: (mode: LeaderboardVisibility) => void;
}

/** How the driver is named on the boards. */
export function useShownAs(): ShownAsChoice {
  const [mode, setMode] = useState<LeaderboardVisibility | null>(null);
  useEffect(() => {
    let isGone = false;
    getMyVisibility().then(
      (answer) => !isGone && setMode(answer.mode),
      () => {},
    );
    return () => {
      isGone = true;
    };
  }, []);
  return {
    mode,
    change: (next) => {
      setMode(next);
      setMyVisibility(next).then(
        () => toast.success(next === "hidden" ? "You’re off the boards now. You still see your own rank." : "Saved."),
        () => {
          setMode(mode);
          toast.error("That wasn’t saved. Try again.");
        },
      );
    },
  };
}

export function ShownAsSelect({ choice: { mode, change }, compact, hideLabel }: { choice: ShownAsChoice; compact?: boolean; hideLabel?: boolean }) {
  return mode ? <Select compact={compact} hideLabel={hideLabel} label="Show me as" value={mode} options={SHOWN_AS} onChange={change} /> : null;
}
