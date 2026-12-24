"use client";

import { useSyncExternalStore } from "react";

/** The `stage` breakpoint in app/globals.css. */
const WIDE = "(min-width: 56.25rem)";

const subscribe = (listener: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** True when panels stand side by side, false when they are stacked. For what CSS can't do by itself. */
export const useIsWide = (): boolean => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => true);
