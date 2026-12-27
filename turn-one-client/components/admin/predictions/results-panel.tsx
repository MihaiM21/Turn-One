"use client";

import { useState } from "react";

import { mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { TextField } from "@/components/workbench/field";
import { Figures } from "@/components/workbench/figures";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { count, problemText } from "@/lib/admin/laps";
import { coinTotals, DRIVER_FIELDS, EMPTY_RESULT, filled, numberProblem, resultsLine, resultsOf, settleRace, type Prediction, type Race, type ResultForm, type Settled } from "@/lib/admin/predictions";
import { dayAndTime } from "@/lib/admin/words";
import { f1_2026_drivers, f1_2027_drivers } from "@/lib/constants/f1_2026_drivers_full";
import { groupThousands } from "@/lib/lap/format";
import { ADMIN_PREDICTIONS_PANELS } from "@/lib/workbench/levels";

import { OutcomeLine, useShowOnPhone } from "../panel/parts";

/** Of both seasons: a guess from 2026 can still be waiting. */
const DRIVERS = [{ value: "", label: "Not set" }, ...Array.from(new Set<string>([...f1_2027_drivers, ...f1_2026_drivers]), (d) => ({ value: d, label: d }))];

const guess = (value: string | null | undefined) => value || <None />;
const GUESSES: Column<Prediction>[] = [
  { title: "Driver", isName: true, cell: (p) => <span className="font-semibold">{p.username || "Unknown"}</span> },
  ...DRIVER_FIELDS.map((f): Column<Prediction> => ({ title: f.label, isName: true, cell: (p) => guess(p[f.key]) })),
  { title: "Coins", cell: (p) => groupThousands(p.coinsWagered) },
  { title: "Pays", cell: (p) => groupThousands(p.potentialPayout) },
];

interface ResultsPanelProps {
  id: string | null;
  race: Race | undefined;
  isListed: boolean;
  settled: Settled | null;
  onSettled: (race: string, outcome: Settled) => void;
}

export function ResultsPanel({ id, race, isListed, settled, onSettled }: ResultsPanelProps) {
  const top = useShowOnPhone(id, isListed);
  return (
    <Panel title={ADMIN_PREDICTIONS_PANELS.results} className="flex-1">
      <div ref={top} className="scroll-mt-24">
        {!id ? (
          <PanelNote>Pick a race to see its predictions and enter what happened.</PanelNote>
        ) : !race ? (
          <PanelNote>{isListed ? "There is no race here." : "Loading the race…"}</PanelNote>
        ) : (
          <Results race={race} settled={settled} onSettled={onSettled} />
        )}
      </div>
    </Panel>
  );
}

function Results({ race, settled, onSettled }: { race: Race; settled: Settled | null; onSettled: ResultsPanelProps["onSettled"] }) {
  const [form, setForm] = useState<ResultForm>(EMPTY_RESULT);
  const [isAsking, setAsking] = useState(false);
  const [isWorking, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (part: Partial<ResultForm>) => setForm((old) => ({ ...old, ...part }));
  const coins = coinTotals(race.waiting);
  const canSettle = filled(form) > 0 && resultsOf(form) !== null;

  async function settle() {
    setWorking(true);
    setProblem(null);
    try {
      const outcome = await settleRace(race, form);
      setForm(EMPTY_RESULT);
      onSettled(race.id, outcome);
    } catch (error) {
      setProblem(problemText(error, "The race wasn’t settled. Try again."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="pb-3">
      <div className="px-edge">
        <p className="text-lead font-semibold leading-snug text-ink">{race.name}</p>
        <p className="leading-snug text-ink-mid">
          {race.place}
          {race.startsAt ? `, ${dayAndTime(race.startsAt)}` : ""}
        </p>
      </div>
      {settled ? (
        <div role="status" className="mt-2.5 border-y border-panel-line py-2">
          <p className="px-edge pb-1.5 text-ink">Settled {count(settled.settledCount, "prediction")}.</p>
          <Figures
            className="pb-1"
            figures={[
              { name: "Won", value: settled.winnersCount },
              { name: "Partly", value: settled.partialWinnersCount },
              { name: "Lost", value: settled.losersCount },
              { name: "Coins paid", value: settled.totalCoinsAwarded },
              { name: "Points given", value: settled.totalPointsAwarded },
            ]}
          />
          {settled.settledUsernames.length ? <p className="px-edge leading-snug text-ink-dim">{settled.settledUsernames.join(", ")}</p> : null}
        </div>
      ) : null}
      {race.waiting.length ? (
        <div className="mt-2.5 border-t border-panel-line pt-2">
          <div className="overflow-x-auto">
            <DataTable columns={GUESSES} rows={race.waiting} rowKey={(p) => p.id} />
          </div>
          <p className="border-t border-panel-line px-edge pt-1.5 text-ink-dim">
            {count(coins.wagered, "coin")} on this race, {count(coins.payout, "coin")} if everybody wins.
          </p>
        </div>
      ) : (
        <p className="mt-2.5 px-edge text-ink-mid">No prediction is waiting on this race.</p>
      )}
      <form
        className="mt-3 grid grid-cols-1 gap-2.5 border-t border-panel-line px-edge pt-3 @[420px]:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSettle) setAsking(true);
        }}
      >
        {DRIVER_FIELDS.map((f) => (
          <Select key={f.key} label={f.label} value={form[f.key]} options={DRIVERS} onChange={(driver) => set({ [f.key]: driver })} className="min-w-0 justify-between [&>select]:min-w-0" />
        ))}
        <Select
          label="Safety car"
          value={form.safetyCar}
          options={[
            { value: "", label: "Not set" },
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
          onChange={(safetyCar) => set({ safetyCar: safetyCar as ResultForm["safetyCar"] })}
          className="justify-between"
        />
        <TextField label="Lap of the first retirement" inputMode="numeric" value={form.firstRetirementLap} onChange={(e) => set({ firstRetirementLap: e.target.value })} problem={numberProblem("firstRetirementLap", form.firstRetirementLap)} />
        <TextField label="Number of retirements" inputMode="numeric" value={form.numberOfDnfs} onChange={(e) => set({ numberOfDnfs: e.target.value })} problem={numberProblem("numberOfDnfs", form.numberOfDnfs)} />
        <div className="@[420px]:col-span-2">
          <button type="submit" disabled={!canSettle || isWorking} className={mainButtonClass}>
            {isWorking ? "Settling…" : `Settle ${count(race.waiting.length, "prediction")}`}
          </button>
          {filled(form) ? null : <p className="mt-1.5 text-ink-dim">Fill in at least one result.</p>}
        </div>
      </form>
      <OutcomeLine outcome={problem ? { text: problem, isProblem: true } : null} className="pb-0 pt-2" />
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Settle the ${race.name}?`}
        text={`${count(race.waiting.length, "prediction")} will be settled with: ${resultsLine(form)}. Coins are paid out and this can’t be undone.`}
        action="Settle it"
        cancel="Not yet"
        onConfirm={() => void settle()}
      />
    </div>
  );
}
