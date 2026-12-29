"use client";

import { useEffect, useState } from "react";

import { TrackPanel } from "@/components/lap/track-panel";
import { LapContext } from "@/components/lap/use-lap";
import { isCalm } from "@/components/workbench/arrange";
import { createLapStore } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { ghostAt } from "@/lib/live/follow";

import { useEveryMoment, useLiveStore } from "./use-live";

/** Where you are on the circuit, and where your best lap was at this moment. */
export function LiveTrackPanel({ view }: { view: LapView }) {
  const live = useLiveStore();
  const [store] = useState(() => createLapStore(view, { isCalm, at: 0 }));
  useEffect(() => store.dispose, [store]);
  useEveryMoment(() => {
    const { now, atM } = live.get();
    const reference = live.reference();
    if (!now || atM === null || !reference) return;
    store.set({ at: Math.min(view.endM, atM), ghost: ghostAt(reference, now.timeS) });
  });
  return (
    <LapContext value={store}>
      <TrackPanel className="flex-1" isLive />
    </LapContext>
  );
}
