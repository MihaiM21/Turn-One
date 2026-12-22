"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GRID_M } from "@/lib/lap/from-telemetry";
import { getLaps, getSession, getSessionLapTelemetry, getSummary, SimApiError, type SimLap, type SimSession, type SimSessionSummary } from "@/lib/simracing/api";
import type { LapTelemetryDto } from "@/lib/simracing/protocol";
import { simTelemetryService, type LapProcessedEvent } from "@/lib/simTelemetryService";

export interface SessionData {
  /** "missing" also when no session was asked for. */
  status: "loading" | "ready" | "missing" | "unreachable";
  session: SimSession | null;
  laps: SimLap[];
  summary: SimSessionSummary | null;
  /** Reads the laps again, after they were processed. */
  refresh: () => void;
  setSession: (session: SimSession) => void;
}

type Answer = Omit<SessionData, "refresh" | "setSession"> & { id: string | null };
const EMPTY = { session: null, laps: [], summary: null };
const LOADING = { status: "loading" as const, ...EMPTY };
const NOTHING = { status: "missing" as const, ...EMPTY };

/** A session with its laps. While it is being driven, new laps show up by themselves. */
export function useSession(id: string | null): SessionData {
  const [data, setData] = useState<Answer>({ id, ...LOADING });

  useEffect(() => {
    if (id === null) return;
    let isGone = false;
    void Promise.allSettled([getSession(id), getLaps(id), getSummary(id)]).then(([session, laps, summary]) => {
      if (isGone) return;
      if (session.status === "rejected") {
        const isAnswer = session.reason instanceof SimApiError;
        return setData({ id, status: isAnswer ? "missing" : "unreachable", session: null, laps: [], summary: null });
      }
      setData({
        id,
        status: "ready",
        session: session.value,
        laps: laps.status === "fulfilled" ? laps.value : [],
        summary: summary.status === "fulfilled" ? summary.value : null,
      });
    });
    return () => {
      isGone = true;
    };
  }, [id]);

  const refresh = useCallback(() => {
    if (id === null) return;
    // What is on screen stays when the server doesn't answer.
    getLaps(id).then((laps) => setData((d) => ({ ...d, laps })), () => {});
    getSummary(id).then((summary) => setData((d) => ({ ...d, summary })), () => {});
  }, [id]);
  const setSession = useCallback((session: SimSession) => setData((d) => ({ ...d, session })), []);

  const isLive = (data.id === id && data.session?.isActive) ?? false;
  useEffect(() => {
    if (!isLive || id === null) return;
    const onLap = (e: LapProcessedEvent) => {
      if (e.sessionId === id) refresh();
    };
    simTelemetryService.onLapProcessed(onLap);
    void simTelemetryService.connect();
    return () => {
      simTelemetryService.offLapProcessed(onLap);
      void simTelemetryService.disconnect();
    };
  }, [id, isLive, refresh]);

  return useMemo(() => {
    // The one before isn't an answer for this one.
    const { id: answered, ...answer } = data;
    const now = id === null ? NOTHING : answered === id ? answer : LOADING;
    return { ...now, refresh, setSession };
  }, [data, id, refresh, setSession]);
}

/** What the server has for a lap: "none" while it isn't processed, "locked" when it is somebody else's and the plan doesn't cover that. */
export type Telemetry = LapTelemetryDto | "none" | "locked" | "unreachable";

async function load(id: string, lap: number): Promise<Telemetry> {
  try {
    const dto = await getSessionLapTelemetry(id, lap, { step: GRID_M });
    return dto.sampleCount > 1 ? dto : "none";
  } catch (error) {
    if (!(error instanceof SimApiError)) return "unreachable";
    return error.isPlanGated ? "locked" : error.status === 404 ? "none" : "unreachable";
  }
}

export interface Pair {
  id: string;
  lap: number;
  ref: number | null;
  telemetry: Telemetry;
  refTelemetry: Telemetry | null;
}

/** The telemetry of two laps. The ones before stay until the new ones are there; laps already read aren't asked for again. */
export function useLapPair(id: string | null, lap: number | null, ref: number | null, version: number): Pair | null {
  const [pair, setPair] = useState<Pair | null>(null);
  const read = useRef(new Map<string, Promise<Telemetry>>());

  useEffect(() => {
    if (lap === null || id === null) return;
    let isGone = false;
    const get = (n: number) => {
      const key = `${id}/${n}/${version}`;
      let answer = read.current.get(key);
      if (!answer) {
        answer = load(id, n);
        read.current.set(key, answer);
        // Only an answer is worth keeping.
        void answer.then((t) => typeof t === "string" && read.current.delete(key));
      }
      return answer;
    };
    void Promise.all([get(lap), ref === null ? null : get(ref)]).then(([telemetry, refTelemetry]) => {
      if (!isGone) setPair({ id, lap, ref, telemetry, refTelemetry });
    });
    return () => {
      isGone = true;
    };
  }, [id, lap, ref, version]);

  return pair?.id === id ? pair : null;
}
