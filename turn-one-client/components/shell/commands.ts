"use client";

import { useEffect, useSyncExternalStore } from "react";

/** Something search can do on the page you are on, besides going to another one. */
export interface Command {
  title: string;
  hint?: string;
  words?: string;
  run: () => void;
}

export interface CommandGroup {
  title: string;
  commands: Command[];
}

const NONE: readonly CommandGroup[] = [];
let groups = NONE;
const listeners = new Set<() => void>();
const change = (next: readonly CommandGroup[]) => {
  groups = next;
  for (const listener of listeners) listener();
};

/** Adds to search while the component is on screen. Keep `group` the same object between renders. */
export function useCommands(group: CommandGroup, { isFirst = false }: { /** Above the groups already there. */ isFirst?: boolean } = {}): void {
  useEffect(() => {
    change(isFirst ? [group, ...groups] : [...groups, group]);
    return () => change(groups.filter((g) => g !== group));
  }, [group, isFirst]);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const usePageCommands = (): readonly CommandGroup[] => useSyncExternalStore(subscribe, () => groups, () => NONE);
