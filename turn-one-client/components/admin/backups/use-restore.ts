"use client";

import { useEffect, useState } from "react";

import { useLatest } from "@/hooks/use-latest";
import { getLatestRestore, getRestore, type RestoreJob } from "@/lib/admin/backups";
import { holdUnauthorized } from "@/lib/auth-utils";
import { SimApiError } from "@/lib/simracing/api";

const EVERY_MS = 2000;
/** The server may be restarting: this long without an answer before saying so. */
const GIVE_UP_MS = 10 * 60_000;

export interface Watched {
  job: RestoreJob;
  hasSafety: boolean;
  /** Set when asking is no use any more, with why. */
  lost: string | null;
}

/** The restore being watched: one started here, or one that was already running. */
export function useRestore(onOver: (job: RestoreJob) => void) {
  const [watched, setWatched] = useState<Watched | null>(null);
  const [round, setRound] = useState(0);
  const over = useLatest(onOver);

  useEffect(() => {
    getLatestRestore().then(
      (job) => job?.state === "running" && setWatched((now) => now ?? { job, hasSafety: false, lost: null }),
      () => {},
    );
  }, []);

  const isWatching = watched !== null;
  useEffect(() => (isWatching ? holdUnauthorized() : undefined), [isWatching]);

  const id = watched && watched.job.state === "running" && !watched.lost ? watched.job.id : null;
  useEffect(() => {
    if (!id) return;
    let isGone = false;
    let timer: ReturnType<typeof setTimeout>;
    let answeredAt = Date.now();
    let unknown = 0;
    const ask = () =>
      getRestore(id).then(
        (job) => {
          if (isGone) return;
          answeredAt = Date.now();
          unknown = 0;
          setWatched((now) => now && { ...now, job });
          if (job.state === "running") timer = setTimeout(ask, EVERY_MS);
          else over.current(job);
        },
        (error: unknown) => {
          if (isGone) return;
          unknown = error instanceof SimApiError && error.status === 404 ? unknown + 1 : 0;
          const lost = unknown >= 3 ? "The server no longer knows about this restore." : Date.now() - answeredAt > GIVE_UP_MS ? "The server hasn’t answered for 10 minutes." : null;
          if (lost) setWatched((now) => now && { ...now, lost });
          else timer = setTimeout(ask, EVERY_MS);
        },
      );
    timer = setTimeout(ask, EVERY_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
    };
  }, [id, round, over]);

  return {
    watched,
    watch: (job: RestoreJob, hasSafety: boolean) => setWatched({ job, hasSafety, lost: null }),
    askAgain: () => {
      setWatched((now) => now && { ...now, lost: null });
      setRound((n) => n + 1);
    },
    close: () => setWatched(null),
  };
}
