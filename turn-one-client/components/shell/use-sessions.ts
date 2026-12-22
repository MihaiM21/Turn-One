"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { getMySessions, type SimSession } from "@/lib/simracing/api";

import type { Sessions } from "./shell-context";

/** Read once for the whole app, and again whenever you come back to the tab. */
export function useSessions(): Sessions {
  const [all, setAll] = useState<SimSession[] | null | undefined>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let isGone = false;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      getMySessions()
        .then((sessions) => !isGone && setAll([...sessions].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))))
        // What is already there stays; a new try comes with the next visit to the tab.
        .catch(() => !isGone && setAll((old) => old ?? undefined));
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => {
      isGone = true;
      document.removeEventListener("visibilitychange", load);
    };
  }, [asked]);
  const forget = useCallback((ids: readonly string[]) => setAll((old) => old?.filter((s) => !ids.includes(s.id))), []);
  const reload = useCallback(() => setAsked((n) => n + 1), []);
  return useMemo(() => ({ all, forget, reload }), [all, forget, reload]);
}
