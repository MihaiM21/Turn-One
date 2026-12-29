import type { GamesPanelId } from "@/lib/workbench/levels";

/** The `?tab=` of old links, and the panel each one means. */
const TABS: Record<string, GamesPanelId> = {
  predictions: "predict",
  "my-predictions": "mine",
  trivia: "trivia",
  leaderboard: "standings",
  stats: "stats",
};

export const panelForTab = (tab: string | null): GamesPanelId | null => (tab && Object.hasOwn(TABS, tab) ? TABS[tab] : null);
