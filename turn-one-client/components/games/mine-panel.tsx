"use client";

import { format } from "date-fns";
import { useState } from "react";

import { buttonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { filterPredictions, pickLines, STATUS_WORDS, type PredictionFilter } from "@/lib/games/predictions";
import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";
import { GAMES_PANELS } from "@/lib/workbench/levels";
import { PredictionStatus, type Prediction } from "@/types/game-types";

const FILTERS: [PredictionFilter, string][] = [
  ["all", "All"],
  ["pending", "Waiting"],
  ["settled", "Settled"],
];

export function MinePanel({ predictions, onPredict }: { predictions: ReturnType<typeof useAnswer<Prediction[]>>; onPredict: () => void }) {
  const [filter, setFilter] = useState<PredictionFilter>("all");
  const all = predictions.data;
  const shown = filterPredictions(all ?? [], filter);
  const count = (status: PredictionStatus) => all?.filter((p) => p.status === status).length ?? 0;

  return (
    <Panel title={GAMES_PANELS.mine} className="flex-1">
      {!all ? (
        <PanelNote>{predictions.error ? "Your predictions didn’t load. Open the page again in a minute." : "Loading your predictions…"}</PanelNote>
      ) : all.length === 0 ? (
        <>
          <PanelNote>You haven’t predicted a race yet.</PanelNote>
          <div className="px-edge pb-3">
            <button type="button" onClick={onPredict} className={buttonClass}>
              Predict a race
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="px-edge pb-2 text-ink-mid">
            {count(PredictionStatus.WON)} won, {count(PredictionStatus.PARTIAL)} partly right, {count(PredictionStatus.LOST)} lost.
          </p>
          <Choices label="Which predictions">
            {FILTERS.map(([id, name]) => (
              <Choice key={id} name={name} number={filterPredictions(all, id).length} isOn={filter === id} onClick={() => setFilter(id)} />
            ))}
          </Choices>
          {shown.length === 0 ? <PanelNote>None here.</PanelNote> : null}
          <ul>
            {shown.map((p) => (
              <li key={p.id} className="border-t border-panel-line px-edge py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <h4 className="font-semibold">{p.raceName}</h4>
                  <span className="text-ink-mid">{STATUS_WORDS[p.status]}</span>
                </div>
                <p className="text-ink-dim">
                  {format(new Date(p.raceDateTime), "d MMM yyyy")} · {groupThousands(p.coinsWagered)} coins staked
                </p>
                <p className="mt-1 text-ink-mid">{pickLines(p).map(([name, value]) => `${name}: ${value}`).join(" · ")}</p>
                {p.status !== PredictionStatus.PENDING ? (
                  <p className="mt-1">
                    {groupThousands(p.pointsEarned || 0)} points ·{" "}
                    <span className={cn("font-semibold", p.coinsEarned > 0 && "text-gained")}>
                      {p.coinsEarned > 0 ? "+" : ""}
                      {groupThousands(p.coinsEarned || 0)} coins
                    </span>
                    {p.accuracyPercentage == null ? null : ` · ${p.accuracyPercentage}% right`}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
