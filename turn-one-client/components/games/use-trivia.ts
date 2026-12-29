"use client";

import { useState } from "react";

import { useAnswer } from "@/hooks/use-answer";
import { notifyBalanceChanged } from "@/lib/balance-events";
import { triviaService } from "@/lib/gameService";
import type { TriviaResult } from "@/types/game-types";

const said = (error: unknown, otherwise: string) => (error instanceof Error && error.message ? error.message : otherwise);

/** Kept by the page: a question that was asked stays the one that is on. */
export function useTrivia(onAnswered: () => void) {
  const [round, setRound] = useState(0);
  const question = useAnswer(`trivia ${round}`, () => triviaService.getRandomTrivia());
  const [picked, setPicked] = useState("");
  const [result, setResult] = useState<TriviaResult | null>(null);
  const [isSending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    if (!picked || !question.data) return;
    setSending(true);
    setProblem(null);
    try {
      setResult(await triviaService.submitAttempt({ triviaId: question.data.id, selectedAnswer: picked }));
      notifyBalanceChanged();
      onAnswered();
    } catch (error) {
      setProblem(said(error, "Your answer didn’t arrive. Try again."));
    }
    setSending(false);
  }

  const next = () => {
    setPicked("");
    setResult(null);
    setProblem(null);
    setRound((r) => r + 1);
  };

  return { question, picked, setPicked, result, isSending, problem, send, next };
}
