"use client";

import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";

import { useIsomorphicLayoutEffect } from "@/components/workbench/surface";
import type { LapState, LapStore } from "@/lib/lap/store";

export const LapContext = createContext<LapStore | null>(null);

export function useLapStore(): LapStore {
  const store = useContext(LapContext);
  if (!store) throw new Error("a lap panel needs a LapWorkbench around it");
  return store;
}

/** One value of the lap's state; the component renders again only when that value changes. */
export function useLapState<T>(select: (state: LapState) => T): T {
  const store = useLapStore();
  const read = () => select(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
}

/** Runs on every change of the lap's state, outside React: cursors move many times a second. */
export function useLapChange(store: LapStore, onChange: (now: LapState, before: LapState) => void) {
  const latest = useRef(onChange);
  useIsomorphicLayoutEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => store.subscribe((before) => latest.current(store.get(), before)), [store]);
}
