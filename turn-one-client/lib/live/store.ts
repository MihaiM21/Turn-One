import { follow, nobody, type Live, type Measure, type Moment, type Reference } from "./follow";

export type Feed = "connecting" | "waiting" | "driving" | "paused" | "disconnected";

export interface LiveStore<Against extends Measure = Reference> {
  get: () => Live;
  /** Called at most once for every frame the screen draws. */
  subscribe: (listener: () => void) => () => void;
  take: (moment: Moment) => void;
  measureAgainst: (reference: Against | null) => void;
  reference: () => Against | null;
}

/** What is happening right now, kept outside React: it changes twenty times a second. */
export function createLiveStore<Against extends Measure = Reference>(clock: () => number = () => performance.now() / 1000): LiveStore<Against> {
  let live = nobody;
  let reference: Against | null = null;
  let isQueued = false;
  const listeners = new Set<() => void>();
  const tell = () => {
    isQueued = false;
    for (const listener of listeners) listener();
  };
  const queue = () => {
    if (isQueued) return;
    isQueued = true;
    // A hidden tab doesn't draw, and has nobody to tell.
    requestAnimationFrame(tell);
  };
  return {
    get: () => live,
    reference: () => reference,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    take: (moment) => {
      live = follow(live, moment, clock(), reference);
      queue();
    },
    measureAgainst: (next) => {
      reference = next;
      queue();
    },
  };
}
