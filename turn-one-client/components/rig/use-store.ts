"use client";

import { useSyncExternalStore } from "react";

import type { Store } from "@/lib/rig/controls";

/** The page may still be hydrating when the drawing starts, so that pass has to see the server's value. */
export const useStore = <T,>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get, () => store.initial);
