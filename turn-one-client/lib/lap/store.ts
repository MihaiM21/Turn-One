import type { ChannelId } from "./channels";
import { metresAt, valueAt } from "./lap";
import { levelNamed, type LevelId } from "@/lib/workbench/levels";
import type { LapView } from "./view";

/** What the traces run along. */
export type TraceAxis = "distance" | "time";
export type TrackColour = "gap" | "speed" | "pedals" | "gear";

/** What every panel of a lap shares: move one and the others follow. */
export interface LapState {
  level: LevelId;
  /** Metres from the start line. */
  at: number;
  /** Number of the picked corner; 0 for the whole lap. */
  corner: number;
  /** The stretch of the lap on the distance axis, metres. */
  from: number;
  to: number;
  playing: boolean;
  /** Times real speed. */
  rate: number;
  channels: readonly ChannelId[];
  colour: TrackColour;
  /** Speed standing beside the track in a picked corner. */
  wall: boolean;
  axis: TraceAxis;
  /** Where the other car is, metres, when it isn't worked out from the lap itself. */
  ghost?: number | null;
}

export interface LapStore {
  lap: LapView;
  get: () => LapState;
  /** The listener gets the state before the change, to see what moved. */
  subscribe: (listener: (before: LapState) => void) => () => void;
  set: (change: Partial<LapState>) => void;
  setLevel: (level: LevelId) => void;
  moveTo: (metres: number) => void;
  /** Goes to a corner; the same one again goes back to the whole lap. */
  pick: (corner: number) => void;
  /** The next or previous corner, around the lap. */
  step: (by: number) => void;
  zoom: (from: number, to: number) => void;
  toggleChannel: (id: ChannelId) => void;
  togglePlay: () => void;
  dispose: () => void;
}

/** Room on each side of a picked corner, metres. */
const MARGIN_M = 140;
const ZOOM_MS = 420;
/** Closest you can zoom in, metres. */
const NARROWEST_M = 160;

interface Options {
  level?: LevelId;
  axis?: TraceAxis;
  /** A point to open on, metres; in a corner it opens the corner. */
  at?: number | null;
  /** True when nothing may move by itself. */
  isCalm?: () => boolean;
}

export function createLapStore(lap: LapView, { level = "new", axis = "distance", at = null, isCalm = () => false }: Options = {}): LapStore {
  const listeners = new Set<(before: LapState) => void>();
  const worst = lap.corners.reduce((a, b) => (b.lossS > a.lossS ? b : a), lap.corners[0]);
  let state: LapState = {
    level,
    // Start where the most time went: it is the first thing worth reading.
    at: worst?.apexM ?? 0,
    corner: 0,
    from: 0,
    to: lap.endM,
    playing: false,
    rate: 4,
    channels: levelNamed(level).channels,
    colour: lap.refNumber === null ? "speed" : "gap",
    wall: true,
    axis,
  };
  let zooming = 0;
  let playing = 0;

  const get = () => state;
  function set(change: Partial<LapState>) {
    const before = state;
    state = { ...state, ...change };
    for (const listener of listeners) listener(before);
  }
  const clampM = (m: number) => Math.max(0, Math.min(lap.endM, m));

  function zoom(from: number, to: number) {
    cancelAnimationFrame(zooming);
    const width = Math.max(NARROWEST_M, to - from);
    const a = Math.max(0, Math.min(lap.endM - width, from));
    const target = { from: a, to: Math.min(lap.endM, a + width) };
    if (isCalm()) return set(target);
    const start = { from: state.from, to: state.to };
    let began = 0;
    const frame = (now: number) => {
      began ||= now;
      const t = Math.min(1, (now - began) / ZOOM_MS);
      const k = 1 - (1 - t) ** 3;
      set({ from: start.from + (target.from - start.from) * k, to: start.to + (target.to - start.to) * k });
      if (t < 1) zooming = requestAnimationFrame(frame);
    };
    zooming = requestAnimationFrame(frame);
  }

  if (at !== null) {
    const corner = lap.corners.find((c) => at >= c.fromM && at <= c.toM);
    state = corner
      ? { ...state, corner: corner.number, at: corner.apexM, from: Math.max(0, corner.fromM - MARGIN_M), to: Math.min(lap.endM, corner.toM + MARGIN_M) }
      : { ...state, at: clampM(at) };
  }

  const cornerNamed = (number: number) => lap.corners.find((c) => c.number === number);
  const stop = () => {
    cancelAnimationFrame(playing);
    if (state.playing) set({ playing: false });
  };

  function pick(number: number) {
    stop();
    const corner = number === state.corner ? undefined : cornerNamed(number);
    if (corner) {
      set({ corner: number, at: corner.apexM });
      zoom(corner.fromM - MARGIN_M, corner.toM + MARGIN_M);
    } else {
      set({ corner: 0 });
      zoom(0, lap.endM);
    }
  }

  function togglePlay() {
    if (state.playing) return stop();
    const corner = cornerNamed(state.corner);
    const end = corner ? clampM(corner.toM + MARGIN_M) : lap.endM;
    const start = corner ? clampM(corner.fromM - MARGIN_M) : 0;
    // From the start, unless the cursor was left somewhere on the way.
    const isAtRest = state.at >= end - 30 || state.at === (corner ?? worst)?.apexM;
    let seconds = valueAt(lap, lap.time, isAtRest ? start : state.at);
    let last = 0;
    set({ playing: true, at: metresAt(lap, seconds) });
    const frame = (now: number) => {
      // A tab that was in the background doesn't jump ahead.
      seconds += Math.min(0.06, last ? (now - last) / 1000 : 0) * state.rate;
      last = now;
      const at = Math.min(end, metresAt(lap, seconds));
      set({ at });
      if (at >= end - 1) stop();
      else playing = requestAnimationFrame(frame);
    };
    playing = requestAnimationFrame(frame);
  }

  return {
    lap,
    get,
    set,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setLevel: (next) => set({ level: next, channels: levelNamed(next).channels }),
    moveTo: (metres) => {
      stop();
      set({ at: clampM(metres) });
    },
    pick,
    step: (by) => {
      const count = lap.corners.length;
      if (count) pick(((((state.corner || (by > 0 ? 0 : 1)) - 1 + by) % count) + count) % count + 1);
    },
    zoom,
    toggleChannel: (id) =>
      set({ channels: state.channels.includes(id) ? state.channels.filter((c) => c !== id) : [...state.channels, id] }),
    togglePlay,
    dispose: () => {
      cancelAnimationFrame(zooming);
      cancelAnimationFrame(playing);
    },
  };
}
