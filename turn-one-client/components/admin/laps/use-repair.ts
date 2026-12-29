"use client";

import { useEffect, useState } from "react";

import { getNewestRepair, getRepair, isRunning, problemText, startRepair, type RepairJob } from "@/lib/admin/laps";
import { useLatest } from "@/hooks/use-latest";
import { SimApiError } from "@/lib/simracing/api";

/** The repair that runs, or the last one. `onDone` when one ends while the page is open. */
export function useRepair(onDone: () => void) {
  const [job, setJob] = useState<RepairJob | null>(null);
  const [isStarting, setStarting] = useState(false);
  const done = useLatest(onDone);

  useEffect(() => {
    getNewestRepair().then(
      (newest) => setJob((now) => now ?? newest ?? null),
      () => {},
    );
  }, []);

  useEffect(() => {
    if (!isRunning(job)) return;
    let isGone = false;
    const timer = setTimeout(() => {
      getRepair(job!.id).then(
        (next) => {
          if (isGone) return;
          setJob(next);
          if (!isRunning(next)) done.current();
        },
        (error: unknown) => {
          if (isGone) return;
          // The server forgets its repairs when it restarts. Anything else: ask again.
          if (!(error instanceof SimApiError && error.status === 404)) return setJob((now) => now && { ...now });
          setJob(null);
          done.current();
        },
      );
    }, 2000);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [job, done]);

  /** The server's reason when it didn't start. */
  const start = async (what: Parameters<typeof startRepair>[0]): Promise<string | null> => {
    setStarting(true);
    try {
      const next = await startRepair(what);
      setJob(next);
      if (!isRunning(next)) done.current();
      return null;
    } catch (error) {
      // Somebody else's repair: show how far it is.
      if (error instanceof SimApiError && error.status === 409) getNewestRepair().then((newest) => setJob(newest ?? null), () => {});
      return problemText(error, "The repair didn’t start. Try again.");
    } finally {
      setStarting(false);
    }
  };

  return { job, isBusy: isStarting || isRunning(job), start, hide: () => setJob(null) };
}

export type Repair = ReturnType<typeof useRepair>;
