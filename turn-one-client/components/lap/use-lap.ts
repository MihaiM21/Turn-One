"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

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
