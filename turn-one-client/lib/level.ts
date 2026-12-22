import { LEVELS, type LevelId } from "@/lib/lap/levels";

/**
 * How much of a lap a driver wants to see. Kept in this browser for now; saving it with the account needs a
 * migration and comes after 2.0.
 */
const KEY = "t1.level";

/** What a driver who hasn't chosen gets. */
export const DEFAULT_LEVEL: LevelId = "new";

/** The driver's choice, or null when they were never asked. */
export function chosenLevel(): LevelId | null {
  try {
    const saved = localStorage.getItem(KEY);
    return LEVELS.find((l) => l.id === saved)?.id ?? null;
  } catch {
    return null;
  }
}

export function chooseLevel(level: LevelId): void {
  try {
    localStorage.setItem(KEY, level);
  } catch {
    // Storage is blocked: they get the default and are asked again.
  }
}
