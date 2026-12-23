"use client";

import { useState } from "react";

import type { Answer } from "@/components/account/said";
import { notifyBalanceChanged } from "@/lib/balance-events";
import { f1_2026_races } from "@/lib/constants/f1_races";
import { racesAhead } from "@/lib/games/calendar";
import { dnfProblem, lapProblem, NO_PICKS, toPrediction, type Picks } from "@/lib/games/predictions";
import { predictionService } from "@/lib/gameService";

/** Kept by the page, so what was picked stays when the panels are arranged anew. */
export function usePredictionForm(predicted: string[], onPlaced: () => void) {
  const [picks, setPicks] = useState<Picks>(NO_PICKS);
  const [isSending, setSending] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [races] = useState(() => racesAhead(f1_2026_races, new Date()));
  const race = races.find((r) => r.raceId === picks.raceId) ?? null;

  const set = (change: Partial<Picks>) => {
    setAnswer(null);
    setPicks((old) => ({ ...old, ...change }));
  };

  const pickRace = (raceId: string) => {
    if (!predicted.includes(raceId)) return set({ raceId });
    set({ raceId: "" });
    setAnswer({ isProblem: true, text: "You have a prediction for that race already. It is in Your predictions." });
  };

  async function send() {
    if (!race || lapProblem(picks.retirementLap) || dnfProblem(picks.dnfs)) return;
    setSending(true);
    setAnswer(null);
    try {
      await predictionService.createPrediction(toPrediction(picks, race));
      notifyBalanceChanged();
      setPicks(NO_PICKS);
      setAnswer({ isProblem: false, text: `Your prediction for the ${race.name} is in, with ${picks.stake} coins on it.` });
      onPlaced();
    } catch (error) {
      setAnswer({ isProblem: true, text: error instanceof Error && error.message ? error.message : "Your prediction wasn’t placed. Try again." });
    }
    setSending(false);
  }

  return { picks, set, pickRace, races, race, predicted, send, isSending, answer };
}
