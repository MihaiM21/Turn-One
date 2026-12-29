"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { useShell } from "@/components/shell/shell-context";
import { useLatest } from "@/hooks/use-latest";
import { formatLapTime } from "@/lib/lap/format";
import { GRID_M, viewSessionLap } from "@/lib/lap/from-telemetry";
import { readTick, type Live } from "@/lib/live/follow";
import { fromSession, fromTrack, isSameDrive, isWholeLap, nameReference, rankReferences } from "@/lib/live/reference";
import { createLiveStore, type Feed, type LiveStore } from "@/lib/live/store";
import { getLaps, getLapTelemetry, getMyTrackLaps, type SimSession } from "@/lib/simracing/api";
import { simMeta } from "@/lib/simracing/sims";
import { simTelemetryService, type ConnectionStatus, type LapProcessedEvent, type SimTick } from "@/lib/simTelemetryService";

export const LiveContext = createContext<LiveStore | null>(null);

export function useLiveStore(): LiveStore {
  const store = useContext(LiveContext);
  if (!store) throw new Error("a live panel needs the live page around it");
  return store;
}

/** One value of what is happening; the component renders again only when that value changes. */
export function useLive<T extends string | number | boolean | null>(select: (live: Live) => T): T {
  const store = useLiveStore();
  const read = () => select(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
}

/** Runs for every new moment, outside React. */
export function useEveryMoment(onMoment: () => void): void {
  const store = useLiveStore();
  const latest = useLatest(onMoment);
  useEffect(() => store.subscribe(() => latest.current()), [store, latest]);
}

/** Nothing for this long, and the sim is paused or closed, milliseconds. */
const QUIET_MS = 3000;

/** The live feed of your own car, or of somebody else's session when `watched` names one. */
export function useLiveFeed(onLap: (lap: LapProcessedEvent) => void, watched?: string): { store: LiveStore; feed: Feed; isOldLink: boolean } {
  const [store] = useState(() => createLiveStore());
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const [isMoving, setMoving] = useState(false);
  const [hasBeen, setBeen] = useState(false);
  const [isOldLink, setOldLink] = useState(false);
  const latest = useLatest(onLap);

  useEffect(() => {
    let quiet: ReturnType<typeof setTimeout>;
    let ticks = 0;
    const onTick = (raw: SimTick) => {
      const moment = readTick(raw);
      if (!moment) return;
      ticks++;
      store.take(moment);
      setMoving(true);
      setBeen(true);
      clearTimeout(quiet);
      quiet = setTimeout(() => setMoving(false), QUIET_MS);
    };
    // Versions before 1.1 speak the old protocol, which this page doesn't read.
    const onPhysics = () => setOldLink(ticks === 0);
    const onProcessed = (lap: LapProcessedEvent) => latest.current(lap);
    simTelemetryService.onStatusChange(setConnection);
    simTelemetryService.onTick(onTick);
    simTelemetryService.onPhysics(onPhysics);
    simTelemetryService.onLapProcessed(onProcessed);
    void simTelemetryService.connect(watched);
    return () => {
      clearTimeout(quiet);
      simTelemetryService.offStatusChange(setConnection);
      simTelemetryService.offTick(onTick);
      simTelemetryService.offPhysics(onPhysics);
      simTelemetryService.offLapProcessed(onProcessed);
      void simTelemetryService.disconnect(watched);
    };
  }, [store, latest, watched]);

  const feed: Feed = isMoving ? "driving" : connection === "connecting" || connection === "reconnecting" ? "connecting" : connection === "disconnected" ? "disconnected" : hasBeen ? "paused" : "waiting";
  return { store, feed, isOldLink };
}

/** The lap to be measured against in this session, looked for again whenever a lap was worked out. */
export function useReference(store: LiveStore, session: SimSession | null, version: number, isTheirs = false): { name: string | null; hasLooked: boolean } {
  const { sessions } = useShell();
  const [found, setFound] = useState<{ id: string; name: string | null } | null>(null);
  const all = useLatest(sessions.all);

  useEffect(() => {
    if (!session) return;
    let isGone = false;
    const look = async () => {
      const own = getLaps(session.id).then(fromSession, () => []);
      const profile = session.trackProfileId;
      const onTrack = profile && !isTheirs ? getMyTrackLaps(profile, { valid: true, limit: 500 }).then((page) => fromTrack(page.items, session.carModel), () => []) : [];
      // By name too: a sim can call a track something else after an update, and then its laps are filed apart.
      const byName = isTheirs ? [] : bestSessionLaps(session, all.current ?? []);
      // Hardly ever more than the first one: the others are for laps that turn out to be half recorded.
      for (const lap of rankReferences([...(await own), ...(await onTrack), ...(await byName)]).slice(0, 4)) {
        const telemetry = await getLapTelemetry(lap.lapId, { step: GRID_M }).catch(() => null);
        if (!telemetry || !isWholeLap(telemetry.lapLengthM, session.trackLengthM)) continue;
        const view = viewSessionLap({ number: lap.number, timeMs: lap.timeMs, telemetry }, null, {
          track: session.track,
          car: session.carModel,
          sim: simMeta(session.source)?.short ?? "The sim",
          recordedAt: "",
          laps: [],
          refName: "",
          isRefBest: false,
        });
        const time = formatLapTime(lap.timeMs);
        if (view) return { name: isTheirs ? `their best, ${time}` : nameReference(lap, time), view, sectorsMs: telemetry.summary.sectorsMs.map((ms) => ms ?? 0), timeMs: lap.timeMs };
      }
      return null;
    };
    look()
      .catch(() => null)
      .then((reference) => {
        if (isGone) return;
        // A lap that is already there is better than none, when this time nothing was found.
        if (reference || store.reference()?.view.lengthM === undefined) store.measureAgainst(reference);
        setFound({ id: session.id, name: reference?.name ?? null });
      });
    return () => {
      isGone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the session object changes with every reload; what matters about it is listed
  }, [store, session?.id, session?.trackProfileId, session?.carModel, version, all]);

  return { name: found && found.id === session?.id ? found.name : null, hasLooked: found?.id === session?.id };
}

async function bestSessionLaps(session: SimSession, all: SimSession[]) {
  const best = all
    .filter((s) => s.id !== session.id && isSameDrive(s, session) && s.bestLapMs > 0)
    .sort((a, b) => a.bestLapMs - b.bestLapMs)[0];
  return best ? getLaps(best.id).then(fromSession, () => []) : [];
}

export const tellAboutLap = (lap: LapProcessedEvent, open: () => void) =>
  toast.success(`Lap ${lap.lapNumber}${lap.lapTimeMs ? `, ${formatLapTime(lap.lapTimeMs)}` : ""}${lap.isValid ? "" : ", not valid"}`, {
    action: { label: "Open it", onClick: open },
  });
