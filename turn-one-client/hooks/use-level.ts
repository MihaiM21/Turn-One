"use client";

import { useSyncExternalStore } from "react";

import { chosenLevel, DEFAULT_LEVEL, onLevelChange } from "@/lib/level";
import type { LevelId } from "@/lib/workbench/levels";

const read = () => chosenLevel() ?? DEFAULT_LEVEL;

/** The level every app page starts from. Change it with `chooseLevel`. */
export const useLevel = (): LevelId => useSyncExternalStore(onLevelChange, read, () => DEFAULT_LEVEL);
