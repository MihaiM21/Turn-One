"use client";

import { useEffect, useState } from "react";

import { readTick, type Live, type Measure } from "@/lib/live/follow";
import { createRecorder } from "@/lib/live/recorder";
import { createLiveStore } from "@/lib/live/store";
import { openOverlay } from "@/lib/simracing/overlay-links";
import { simTelemetryService, type ConnectionStatus, type LapProcessedEvent, type SimStatic, type SimTick } from "@/lib/simTelemetryService";

/** Nothing for this long, and the car is parked: the overlay leaves the picture, milliseconds. */
const QUIET_MS = 10_000;
const TRY_AGAIN_MS = 5000;

export type OverlayState = "connecting" | "waiting" | "driving" | "parked" | "off";

export interface OverlayFeed {
  state: OverlayState;
  live: Live;
  lastMs: number | null;
  bestMs: number | null;
}

/** What the owner of a link is doing right now, measured against the best lap since the overlay was opened. */
export function useOverlayFeed(token: string): OverlayFeed {
  const [store] = useState(() => createLiveStore<Measure>());
  const [live, setLive] = useState<Live>(() => store.get());
  const [state, setState] = useState<OverlayState>("connecting");
  const [laps, setLaps] = useState<{ lastMs: number | null; bestMs: number | null }>({ lastMs: null, bestMs: null });

  useEffect(() => {
    const recorder = createRecorder();
    let isGone = false;
    // Status changes of our own making say nothing about the connection.
    let isStarting = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let drive = "";

    const later = () => {
      clearTimeout(retry);
      if (!isGone) retry = setTimeout(() => void start(), TRY_AGAIN_MS);
    };
    async function start() {
      if (isStarting || isGone) return;
      isStarting = true;
      let isOpen = false;
      const watch = (status: ConnectionStatus) => (isOpen = status === "connected");
      simTelemetryService.onStatusChange(watch);
      try {
        const opened = await openOverlay(token);
        // There is one connection for the page: it isn't ours any more.
        if (isGone) return;
        if (!opened) return setState("off");
        await simTelemetryService.disconnect();
        await simTelemetryService.connect(undefined, opened.key);
        if (isOpen) setState((now) => (now === "connecting" ? "waiting" : now));
        else later();
      } catch {
        later();
      } finally {
        simTelemetryService.offStatusChange(watch);
        isStarting = false;
      }
    }

    const forget = () => {
      recorder.forget();
      store.measureAgainst(null);
      setLaps({ lastMs: null, bestMs: null });
    };
    // The key is only good for half an hour: after that a dropped connection needs a new one.
    const onStatus = (status: ConnectionStatus) => status === "disconnected" && !isStarting && later();
    const onTick = (raw: SimTick) => {
      const moment = readTick(raw);
      if (!moment) return;
      store.take(moment);
      recorder.take(store.get());
      setState("driving");
      clearTimeout(quiet);
      quiet = setTimeout(() => setState("parked"), QUIET_MS);
    };
    const onStatic = ({ track, carModel }: SimStatic) => {
      if (drive === `${track} ${carModel}`) return;
      drive = `${track} ${carModel}`;
      forget();
    };
    const onLap = (lap: LapProcessedEvent) => {
      const best = recorder.done(lap.lapNumber, lap.lapTimeMs, lap.isValid);
      if (best) store.measureAgainst(best);
      // The best one is always the lap the gap is to: one that was only half seen can't be.
      setLaps((old) => ({ lastMs: lap.lapTimeMs ?? old.lastMs, bestMs: best?.timeMs ?? old.bestMs }));
    };

    const stop = store.subscribe(() => setLive(store.get()));
    simTelemetryService.onStatusChange(onStatus);
    simTelemetryService.onTick(onTick);
    simTelemetryService.onStatic(onStatic);
    simTelemetryService.onLapProcessed(onLap);
    void start();
    return () => {
      isGone = true;
      clearTimeout(retry);
      clearTimeout(quiet);
      stop();
      simTelemetryService.offStatusChange(onStatus);
      simTelemetryService.offTick(onTick);
      simTelemetryService.offStatic(onStatic);
      simTelemetryService.offLapProcessed(onLap);
      void simTelemetryService.disconnect();
    };
  }, [store, token]);

  return { state, live, ...laps };
}
