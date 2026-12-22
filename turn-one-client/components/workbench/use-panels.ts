"use client";

import { useMemo, useState } from "react";

import { panelsOf, resized, without, withPanel, type Layout } from "@/lib/workbench/layout";
import type { LevelId } from "@/lib/workbench/levels";
import { savedLayout, saveLayout } from "@/lib/workbench/saved";

export interface Panels<Id extends string> {
  layout: Layout<Id>;
  open: Id[];
  /** True when it differs from what the level opens. */
  isChanged: boolean;
  /** Goes up when panels come and go, and not while one is being resized. */
  arrangement: number;
  toggle: (id: Id) => void;
  resize: (path: number[], shares: number[]) => void;
  reset: () => void;
}

/** The panels of a page at a level, with what the driver changed about them. `page` names it in the browser's storage. */
export function usePanels<Id extends string>(page: string, level: LevelId, start: Layout<Id>, known: readonly Id[]): Panels<Id> {
  const saved = useMemo(() => savedLayout(page, level, known), [page, level, known]);
  // Null once the driver went back to the level's own layout.
  const [changes, setChanges] = useState<Partial<Record<LevelId, Layout<Id> | null>>>({});
  const [arrangement, setArrangement] = useState(0);
  const change = level in changes ? (changes[level] ?? null) : saved;
  const layout = change ?? start;
  const open = panelsOf(layout);

  const put = (next: Layout<Id> | null) => {
    setChanges((all) => ({ ...all, [level]: next }));
    saveLayout(page, level, next);
  };
  return {
    layout,
    open,
    isChanged: change !== null,
    arrangement,
    toggle: (id) => {
      const next = open.includes(id) ? without(layout, id) : withPanel(layout, id);
      // The last one stays: an empty page has nothing to say.
      if (!next) return;
      put(next);
      setArrangement((n) => n + 1);
    },
    resize: (path, shares) => put(resized(layout, path, shares)),
    reset: () => {
      put(null);
      setArrangement((n) => n + 1);
    },
  };
}
