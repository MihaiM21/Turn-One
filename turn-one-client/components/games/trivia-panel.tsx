"use client";

import { Said } from "@/components/account/said";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { cn } from "@/lib/utils";
import { GAMES_PANELS } from "@/lib/workbench/levels";

import type { useTrivia } from "./use-trivia";

const LETTERS = ["A", "B", "C", "D"] as const;

export function TriviaPanel({ trivia }: { trivia: ReturnType<typeof useTrivia> }) {
  const { question, picked, result } = trivia;
  const asked = question.isStale ? undefined : question.data;

  if (!asked) {
    return (
      <Panel title={GAMES_PANELS.trivia} className="flex-1">
        {question.isStale ? (
          <PanelNote>Loading a question…</PanelNote>
        ) : question.error ? (
          <>
            <p role="alert" className="px-edge pb-2.5 text-lost">
              The question didn’t load. Try again.
            </p>
            <div className="px-edge pb-3">
              <button type="button" onClick={trivia.next} className={buttonClass}>
                Try again
              </button>
            </div>
          </>
        ) : (
          <PanelNote>There is no question left for you today. Come back tomorrow.</PanelNote>
        )}
      </Panel>
    );
  }

  return (
    <Panel title={GAMES_PANELS.trivia} className="flex-1">
      <div className="space-y-2.5 px-edge pb-4 pt-1">
        <p className="text-ink-dim">
          {asked.category} · {asked.difficulty} · {asked.coinsReward} coins and {asked.experienceReward} XP, a quarter of the XP if you miss
        </p>
        <p className="text-base font-semibold text-ink">{asked.question}</p>
        <div role="group" aria-label="Answers" className="space-y-1.5">
          {LETTERS.map((letter) => {
            const isRight = result?.correctAnswer.toUpperCase() === letter;
            const isMine = picked === letter;
            return (
              <button
                key={letter}
                type="button"
                aria-pressed={isMine}
                aria-disabled={result !== null || trivia.isSending}
                onClick={() => !result && !trivia.isSending && trivia.setPicked(letter)}
                className={cn(
                  "flex min-h-10 w-full items-center gap-2.5 rounded-key bg-panel-raised px-2.5 py-1.5 text-left transition-colors lg:min-h-8",
                  !result && "hover:bg-panel-active",
                  isMine && !result && "bg-panel-active shadow-[inset_0_0_0_2px_var(--color-ink)]",
                  isRight && "shadow-[inset_0_0_0_2px_var(--color-ink)]",
                  result && !isRight && !isMine && "text-ink-dim",
                )}
              >
                <span className="flex-none font-figures text-ink-dim">{letter}</span>
                <span className="min-w-0 flex-1 break-words">{asked[`option${letter}`]}</span>
                {result && (isRight || isMine) ? <span className="flex-none text-ink-mid">{isRight ? (isMine ? "Yours, right" : "Right answer") : "Yours"}</span> : null}
              </button>
            );
          })}
        </div>
        {result ? (
          <>
            <p role="status" className="font-semibold">
              {result.isCorrect ? `Right. ${result.coinsEarned} coins and ${result.experienceEarned} XP are yours.` : `Not right. The answer was ${result.correctAnswer}. ${result.experienceEarned} XP for trying.`}
            </p>
            <button type="button" onClick={trivia.next} className={mainButtonClass}>
              Next question
            </button>
          </>
        ) : (
          <button type="button" disabled={!picked || trivia.isSending} onClick={() => void trivia.send()} className={mainButtonClass}>
            {trivia.isSending ? "Sending…" : "Send answer"}
          </button>
        )}
        <Said answer={trivia.problem ? { isProblem: true, text: trivia.problem } : null} />
      </div>
    </Panel>
  );
}
