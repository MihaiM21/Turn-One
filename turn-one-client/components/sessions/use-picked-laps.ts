"use client";

import { useMemo, useState } from "react";

import { useSession, type SessionData } from "@/components/lap/session/use-session";
import { lapRows, pickLaps } from "@/lib/lap/pick";
import type { LapRow } from "@/lib/lap/view";

interface PickedLaps {
  data: SessionData;
  rows: LapRow[];
  picked: { lap: number; ref: number | null } | null;
  read: (lap: number) => void;
  compare: (lap: number) => void;
}

const NONE = { lap: null, ref: null };

/** A session with the two laps to look at in it. They start again with every other session. */
export function usePickedLaps(id: string | null): PickedLaps {
  const data = useSession(id);
  const [wanted, setWanted] = useState<{ id: string | null; lap: number | null; ref: number | null }>({ id, ...NONE });
  const { lap, ref } = wanted.id === id ? wanted : NONE;
  const { laps } = data;
  return useMemo(() => {
    const picked = pickLaps(laps, { lap, ref });
    return {
      data,
      picked,
      rows: picked ? lapRows(laps, picked) : [],
      // Reading the one it is compared with swaps them.
      read: (next) => setWanted({ id, lap: next, ref: next === picked?.ref ? picked.lap : (picked?.ref ?? null) }),
      compare: (next) => setWanted({ id, lap: picked?.lap ?? null, ref: next }),
    };
  }, [data, laps, id, lap, ref]);
}
