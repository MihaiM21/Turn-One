import { savedChoice } from "@/lib/saved-choice";
import { LEVELS, type LevelId } from "@/lib/workbench/levels";

/** What a driver who hasn't chosen gets. */
export const DEFAULT_LEVEL: LevelId = "new";

/**
 * How much of a lap a driver wants to see. Kept in this browser for now; saving it with the account needs a
 * migration and comes after 2.0.
 */
const level = savedChoice<LevelId>("t1.level", (saved) => LEVELS.find((l) => l.id === saved)?.id ?? null);

/** The driver's choice, or null when they were never asked. */
export const chosenLevel = level.get;
export const chooseLevel = level.set;
export const onLevelChange = level.onChange;
