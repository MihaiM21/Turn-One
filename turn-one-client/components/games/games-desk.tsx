"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { readPredictions } from "@/lib/games/predictions";
import { panelForTab } from "@/lib/games/tabs";
import { leaderboardService, predictionService } from "@/lib/gameService";
import { GAMES_LAYOUTS, GAMES_PANELS, type GamesPanelId } from "@/lib/workbench/levels";

import { JumpTarget } from "./jump-target";
import { MinePanel } from "./mine-panel";
import { PredictPanel } from "./predict-panel";
import { StandingsPanel } from "./standings-panel";
import { StatsPanel } from "./stats-panel";
import { TriviaPanel } from "./trivia-panel";
import { usePredictionForm } from "./use-prediction-form";
import { useTrivia } from "./use-trivia";

const IDS = Object.keys(GAMES_PANELS) as GamesPanelId[];

/** Predicting races, trivia, and where that puts you. */
export function GamesDesk() {
  const pathname = usePathname();
  const wanted = panelForTab(useSearchParams().get("tab"));
  const predictions = useAnswer("predictions", () => predictionService.getUserPredictions().then(readPredictions));
  const stats = useAnswer("stats", () => leaderboardService.getUserStats());
  const form = usePredictionForm(
    predictions.data?.map((p) => p.raceId) ?? [],
    () => {
      predictions.reload();
      stats.reload();
    },
  );
  const trivia = useTrivia(stats.reload);
  const goPredict = () => window.history.replaceState(null, "", `${pathname}?tab=predictions`);

  const panel = (id: GamesPanelId) => {
    const node =
      id === "predict" ? (
        <PredictPanel form={form} />
      ) : id === "trivia" ? (
        <TriviaPanel trivia={trivia} />
      ) : id === "mine" ? (
        <MinePanel predictions={predictions} onPredict={goPredict} />
      ) : id === "standings" ? (
        <StandingsPanel />
      ) : (
        <StatsPanel stats={stats} />
      );
    return { node: <JumpTarget isWanted={wanted === id}>{node}</JumpTarget> };
  };
  return <Desk page="games" ids={IDS} names={GAMES_PANELS} layouts={GAMES_LAYOUTS} panel={panel} asked={wanted} />;
}
