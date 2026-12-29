"use client";

import { useMemo } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { viewSessionLap, type SessionLap } from "@/lib/lap/from-telemetry";
import { bestLap, lapRows } from "@/lib/lap/pick";
import type { LapView } from "@/lib/lap/view";
import { isPiece } from "@/lib/simracing/lap-choice";
import { simMeta } from "@/lib/simracing/sims";

import { useLapPair, type Pair, type SessionData, type Telemetry } from "./use-session";

/**
 * Two laps of a session as the panels draw them. `pair` is null while they load; `view` also when there is
 * nothing to draw, and then `pair` says why.
 */
export function useLapView({ session, laps }: SessionData, picked: { lap: number; ref: number | null } | null, version = 0): { pair: Pair | null; view: LapView | null } {
  const { user } = useAuth();
  const pair = useLapPair(session?.id ?? null, picked?.lap ?? null, picked?.ref ?? null, version);
  const isOwner = !!session && !!user && session.userId === user.id;
  const view = useMemo(() => {
    if (!pair || !session || typeof pair.telemetry === "string") return null;
    const withTelemetry = (number: number, telemetry: Telemetry | null): SessionLap | null =>
      telemetry && typeof telemetry !== "string" ? { number, timeMs: laps.find((l) => l.lapNumber === number)?.lapTimeMs || null, telemetry } : null;
    const ref = pair.ref === null ? null : withTelemetry(pair.ref, pair.refTelemetry);
    const read = laps.find((l) => l.lapNumber === pair.lap);
    const isRefBest = pair.ref !== null && bestLap(laps)?.lapNumber === pair.ref;
    return viewSessionLap(withTelemetry(pair.lap, pair.telemetry)!, ref, {
      track: session.track,
      car: session.carModel || null,
      sim: simMeta(session.source)?.short ?? "The sim",
      recordedAt: session.startedAt,
      laps: lapRows(laps, { lap: pair.lap, ref: pair.ref }),
      isRefBest,
      whyAlone:
        read && isPiece(read)
          ? "Only part of this lap was recorded, so it doesn’t count and there is nothing to compare it with."
          : pair.ref !== null && !ref
            ? `There is nothing recorded for lap ${pair.ref} to compare it with.`
            : undefined,
      refName: isRefBest ? (isOwner ? "your best lap" : "the best lap") : `lap ${pair.ref}`,
    });
  }, [pair, session, laps, isOwner]);
  return { pair, view };
}
