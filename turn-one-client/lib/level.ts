import { LEVELS, type LevelId } from "@/lib/workbench/levels";

/**
 * How much of a lap a driver wants to see. Kept in this browser for now; saving it with the account needs a
 * migration and comes after 2.0.
 */
const KEY = "t1.level";

/** What a driver who hasn't chosen gets. */
export const DEFAULT_LEVEL: LevelId = "new";

/** For when storage is blocked: the choice lasts until the page is closed. */
let thisVisit: LevelId | null = null;
const listeners = new Set<() => void>();

const known = (value: string | null): LevelId | null => LEVELS.find((l) => l.id === value)?.id ?? null;

/** The driver's choice, or null when they were never asked. */
export function chosenLevel(): LevelId | null {
  try {
    return known(localStorage.getItem(KEY)) ?? thisVisit;
  } catch {
    return thisVisit;
  }
}

export function chooseLevel(level: LevelId): void {
  try {
    localStorage.setItem(KEY, level);
    thisVisit = null;
  } catch {
    // They are asked again next time.
    thisVisit = level;
  }
  for (const listener of listeners) listener();
}

/** Also hears a choice made in another tab. */
export function onLevelChange(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
