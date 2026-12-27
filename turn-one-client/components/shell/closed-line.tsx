"use client";

import { useEffect, useSyncExternalStore } from "react";

import { isClosedNow, noticeAnswer, onClosedChange } from "@/lib/maintenance";
import { simApiBase } from "@/lib/simracing/api";

/** One quiet line while Turn One is closed. It asks now and then, and goes when it gets a real answer. */
export function ClosedLine() {
  const isClosed = useSyncExternalStore(onClosedChange, isClosedNow, () => false);
  useEffect(() => {
    if (!isClosed) return;
    // Not /health: that keeps answering while Turn One is closed.
    const ask = setInterval(() => {
      fetch(`${simApiBase()}/api/version/current`, { cache: "no-store" }).then(
        async (res) => noticeAnswer(res.status, res.ok ? null : await res.json().catch(() => null)),
        () => {},
      );
    }, 30_000);
    return () => clearInterval(ask);
  }, [isClosed]);

  if (!isClosed) return null;
  return (
    <p role="status" className="border-b border-panel-line bg-panel-raised px-edge py-2 text-[13px] font-medium text-ink">
      Turn One is closed for a few minutes. Your laps on Turn One Link are safe.
    </p>
  );
}
