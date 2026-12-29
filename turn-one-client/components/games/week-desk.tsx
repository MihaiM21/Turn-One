"use client";

import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { readPredictions } from "@/lib/games/predictions";
import { leaderboardService, predictionService } from "@/lib/gameService";
import { WEEK_LAYOUTS, WEEK_PANELS, type WeekPanelId } from "@/lib/workbench/levels";

import { NextRacePanel } from "./next-race-panel";
import { PicksPanel } from "./picks-panel";

const IDS = Object.keys(WEEK_PANELS) as WeekPanelId[];

/** The race that comes next, and what you have said about the ones before it. */
export function WeekDesk() {
  const stats = useAnswer("stats", () => leaderboardService.getUserStats());
  const predictions = useAnswer("predictions", () => predictionService.getUserPredictions().then(readPredictions));
  const panel = (id: WeekPanelId) => ({ node: id === "next" ? <NextRacePanel /> : <PicksPanel predictions={predictions} stats={stats.data} /> });
  return <Desk page="week" ids={IDS} names={WEEK_PANELS} layouts={WEEK_LAYOUTS} panel={panel} />;
}
