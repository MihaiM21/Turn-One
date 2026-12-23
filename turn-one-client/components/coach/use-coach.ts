"use client";

import { useState } from "react";

import { useAnswer } from "@/hooks/use-answer";
import { useCoaching } from "@/hooks/use-coaching";
import { biggestLoss, deltaTrace, resampleByDistance, toDistanceSeries } from "@/lib/simracing/analysis";
import { getLapChart, getLaps, getMySessions } from "@/lib/simracing/api";
import { bestLap } from "@/lib/simracing/lap-choice";

/** What the coach is looking at, what it has to say about it, and the conversation. */
export function useCoach() {
  const sessions = useAnswer("sessions", getMySessions);
  const [chosen, setChosen] = useState<{ sessionId: string; lapNumber: number | null }>({ sessionId: "", lapNumber: null });
  const sessionId = chosen.sessionId || sessions.data?.[0]?.id || "";
  const lapNumber = chosen.lapNumber;

  const laps = useAnswer(sessionId || null, () => getLaps(sessionId));
  const list = laps.isStale ? [] : (laps.data ?? []);
  const best = bestLap(list)?.lapNumber ?? null;

  // Worked out here from the two laps' traces, so it is there on every plan.
  const isCompared = lapNumber !== null && best !== null && lapNumber !== best;
  const losses = useAnswer(isCompared ? `${sessionId} ${lapNumber} ${best}` : null, async () => {
    const [lap, ref] = (await Promise.all([getLapChart(sessionId, lapNumber!), getLapChart(sessionId, best!)])).map(toDistanceSeries);
    return biggestLoss(deltaTrace(lap, ref, 5), resampleByDistance(lap, 5), 5);
  });

  const coaching = useCoaching(sessionId || undefined, lapNumber);

  return {
    sessions,
    sessionId,
    lapNumber,
    laps: list,
    best,
    isCompared,
    losses,
    tips: coaching.tips,
    tipsStatus: coaching.tipsStatus,
    chatStatus: coaching.chatStatus,
    send: coaching.sendMessage,
    messages: coaching.history,
    clear: coaching.clearHistory,
    pickSession: (id: string) => setChosen({ sessionId: id, lapNumber: null }),
    pickLap: (number: number | null) => setChosen({ sessionId, lapNumber: number }),
  };
}

export type Coach = ReturnType<typeof useCoach>;
