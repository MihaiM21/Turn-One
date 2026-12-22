import { parseLayout, type Layout } from "./layout";
import type { LevelId } from "./levels";

/** Panels a driver opened, closed or resized, kept in this browser for each page and level. */
const keyOf = (page: string, level: LevelId) => `t1.panels.${page}.${level}`;

export function savedLayout<Id extends string>(page: string, level: LevelId, known: readonly Id[]): Layout<Id> | null {
  try {
    return parseLayout(JSON.parse(localStorage.getItem(keyOf(page, level)) ?? "null"), known);
  } catch {
    return null;
  }
}

/** Null goes back to the level's own layout. */
export function saveLayout(page: string, level: LevelId, layout: Layout | null): void {
  try {
    if (layout === null) localStorage.removeItem(keyOf(page, level));
    else localStorage.setItem(keyOf(page, level), JSON.stringify(layout));
  } catch {
    // Storage is blocked: the change lasts for this visit.
  }
}
