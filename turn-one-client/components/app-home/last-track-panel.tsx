"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { lapHref } from "@/components/lap/session/hrefs";
import { TrackPanel } from "@/components/lap/track-panel";
import { LapContext } from "@/components/lap/use-lap";
import { isCalm } from "@/components/workbench/arrange";
import { createLapStore } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";

/** The circuit of your last session. A corner on it opens that corner in the lap. */
export function LastTrackPanel({ sessionId, view }: { sessionId: string; view: LapView }) {
  const router = useRouter();
  const [store] = useState(() => {
    const lap = createLapStore(view, { isCalm });
    const pick = (number: number) => {
      const corner = view.corners.find((c) => c.number === number);
      if (corner) router.push(lapHref(sessionId, { lap: view.number, ref: view.refNumber }, corner.apexM));
    };
    return { ...lap, pick };
  });
  useEffect(() => store.dispose, [store]);
  return (
    <LapContext value={store}>
      <TrackPanel className="flex-1" />
    </LapContext>
  );
}
