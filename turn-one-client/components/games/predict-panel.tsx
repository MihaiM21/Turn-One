"use client";

import { format } from "date-fns";
import type { FormEvent } from "react";

import { Said } from "@/components/account/said";
import { mainButtonClass } from "@/components/workbench/button";
import { TextField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { f1_2026_drivers } from "@/lib/constants/f1_2026_drivers_full";
import { dnfProblem, lapProblem, payout, STAKES, type Picks } from "@/lib/games/predictions";
import { groupThousands } from "@/lib/lap/format";
import { GAMES_PANELS } from "@/lib/workbench/levels";

import type { usePredictionForm } from "./use-prediction-form";

const DRIVERS = [{ value: "", label: "–" }, ...f1_2026_drivers.map((d) => ({ value: d as string, label: d as string }))];

const SAFETY_CAR: { value: Picks["safetyCar"]; label: string }[] = [
  { value: "", label: "–" },
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

const DRIVER_PICKS = [
  ["p1", "1st"],
  ["p2", "2nd"],
  ["p3", "3rd"],
  ["pole", "Pole position"],
  ["fastestLap", "Fastest lap"],
] as const;

const row = "w-full justify-between [&>select]:min-w-0 [&>select]:flex-1 [&>select]:text-right";

export function PredictPanel({ form }: { form: ReturnType<typeof usePredictionForm> }) {
  const { picks, set, races, race } = form;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void form.send();
  };

  return (
    <Panel title={GAMES_PANELS.predict} className="flex-1">
      {races.length === 0 ? (
        <PanelNote>There is no race to predict right now.</PanelNote>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-1.5 px-edge pb-4 pt-1">
          <Select
            label="Race"
            className={row}
            value={picks.raceId}
            onChange={form.pickRace}
            options={[{ value: "", label: "Pick a race" }, ...races.map((r) => ({ value: r.raceId, label: form.predicted.includes(r.raceId) ? `${r.name} (predicted)` : r.name }))]}
          />
          {race ? (
            <p className="text-ink-dim">
              {race.circuit}, {race.country}. Starts {format(race.start, "d MMM, HH:mm")}.
            </p>
          ) : null}
          {DRIVER_PICKS.map(([key, label]) => (
            <Select key={key} label={label} className={row} value={picks[key]} options={DRIVERS} onChange={(value) => set({ [key]: value })} />
          ))}
          <Select label="Safety car" className={row} value={picks.safetyCar} options={SAFETY_CAR} onChange={(safetyCar) => set({ safetyCar })} />
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <TextField
              label="First retirement, lap"
              inputMode="numeric"
              value={picks.retirementLap}
              problem={lapProblem(picks.retirementLap)}
              onChange={(e) => set({ retirementLap: e.target.value })}
            />
            <TextField label="DNFs" inputMode="numeric" value={picks.dnfs} problem={dnfProblem(picks.dnfs)} onChange={(e) => set({ dnfs: e.target.value })} />
          </div>
          <Select label="Coins you stake" className={row} value={picks.stake} options={STAKES.map((s) => ({ value: s, label: groupThousands(s) }))} onChange={(stake) => set({ stake })} />
          <p className="pt-1">
            Pays <b className="font-figures font-semibold">{groupThousands(payout(picks))}</b> coins if at least 80% of your picks are right.
          </p>
          <p className="text-ink-dim">
            With 40% or more right you get your stake back and a part on top; below that, nothing. Each extra pick raises what it pays. Points: 1st 100, 2nd 75, 3rd 50, fastest lap 60, pole 40, safety car 50, first
            retirement 80, DNFs 70.
          </p>
          <div className="pt-1.5">
            <button type="submit" disabled={form.isSending || !race} className={mainButtonClass}>
              {form.isSending ? "Placing it…" : "Place prediction"}
            </button>
          </div>
          <Said answer={form.answer} />
        </form>
      )}
      {races.length === 0 ? <Said answer={form.answer} className="px-edge pb-3" /> : null}
    </Panel>
  );
}
