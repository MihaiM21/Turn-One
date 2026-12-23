"use client";

import { useCallback, useEffect, useState } from "react";

import { useLatest } from "@/hooks/use-latest";

interface Kept<T> {
  key: string | null;
  data: T | undefined;
  error: unknown;
}

/**
 * What the server says to the question named by `key`. An answer that comes after the question changed is
 * dropped, and the one before stays (`isStale`) until the new one is there.
 */
export function useAnswer<T>(key: string | null, load: () => Promise<T>) {
  const [kept, setKept] = useState<Kept<T>>({ key: null, data: undefined, error: null });
  const [version, setVersion] = useState(0);
  const latest = useLatest(load);

  useEffect(() => {
    if (key === null) return;
    let isGone = false;
    latest.current().then(
      (data) => !isGone && setKept({ key, data, error: null }),
      (error: unknown) => !isGone && setKept((old) => ({ key, data: old.key === key ? old.data : undefined, error })),
    );
    return () => {
      isGone = true;
    };
  }, [key, version, latest]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  /** For what an action sent back, without asking again. */
  const put = useCallback((data: T) => setKept((old) => ({ ...old, data, error: null })), []);
  const isStale = kept.key !== key;
  return { data: kept.data, error: isStale ? null : kept.error, isStale, kept, reload, put };
}
