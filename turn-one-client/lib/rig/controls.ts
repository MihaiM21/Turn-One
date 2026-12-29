import { ANATOMY } from "./anatomy";

/** A value that React and the drawing loop share. */
export interface Store<T> {
  /** What the server rendered with. */
  initial: T;
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    initial,
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Set by the visitor: nothing moves on its own. Scrolling still changes scenes. */
export const motionPaused = createStore(false);

/** `live` draws, `still` shows pictures, `waiting` is before we know. */
export const rigMode = createStore<"waiting" | "live" | "still">("waiting");

/** The walk around the exploded car. */
export const tourPart = createStore(0);
/** Moves on by itself until the visitor picks a part. */
export const tourPlaying = createStore(true);

/** Seconds on each part. */
export const TOUR_STEP_S = 4;

export const stepTour = (by: number) => tourPart.set((tourPart.get() + by + ANATOMY.length) % ANATOMY.length);
export function pickPart(index: number) {
  tourPlaying.set(false);
  tourPart.set(index);
}
