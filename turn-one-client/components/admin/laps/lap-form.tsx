"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Select } from "@/components/workbench/select";
import { Switch } from "@/components/workbench/setting";
import { checkForm, formatTime, formOf, KIND_WORDS, LAP_KINDS, sectorSum, type AdminLap, type LapChange } from "@/lib/admin/laps";

const SECTORS = [0, 1, 2] as const;

/** The time, the sectors, the kind and whether the lap counts. */
export function LapForm({ lap, onSave, onCancel }: { lap: AdminLap; onSave: (change: LapChange) => Promise<string | null>; onCancel: () => void }) {
  const [form, setForm] = useState(() => formOf(lap));
  // A field is only judged once it has been left, or once saving was tried.
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const [wasTried, setTried] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const element = useRef<HTMLFormElement>(null);
  useEffect(() => element.current?.querySelector("input")?.focus(), []);

  const { problems, change } = checkForm(form, lap.trackLengthM);
  const shown = (field: string, problem: string | undefined) => (wasTried || left.has(field) ? problem : undefined);
  const made = change && sectorSum(change.sectorsMs);
  const isOff = change && made !== null && change.lapTimeMs !== null && Math.abs(made - change.lapTimeMs) > 50;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!change) {
      requestAnimationFrame(() => element.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    setSaving(true);
    setRefusal(await onSave(change));
    setSaving(false);
  }

  const field = (name: string, label: string, value: string, set: (value: string) => void, problem: string | undefined) => {
    const error = shown(name, problem);
    return (
      <div key={name} className="py-1">
        <div className="flex items-center gap-3">
          <label htmlFor={`lap-${name}`} className="w-[7.2em] flex-none text-ink-dim">
            {label}
          </label>
          <input
            id={`lap-${name}`}
            value={value}
            inputMode="decimal"
            autoComplete="off"
            aria-invalid={!!error}
            aria-describedby={error ? `lap-${name}-problem` : undefined}
            onChange={(e) => set(e.target.value)}
            onBlur={() => setLeft((all) => new Set(all).add(name))}
            className="h-10 w-[130px] min-w-0 rounded-[3px] bg-panel-raised px-2.5 font-figures text-ink aria-invalid:ring-1 aria-invalid:ring-lost lg:h-[30px]"
          />
        </div>
        {error ? (
          <p id={`lap-${name}-problem`} className="mt-1 leading-snug text-lost">
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <form ref={element} onSubmit={submit} noValidate aria-label="Change this lap" className="border-t border-panel-line pt-1.5">
      {field("time", "Time", form.time, (time) => setForm({ ...form, time }), problems.time)}
      {SECTORS.map((i) =>
        field(
          `sector-${i + 1}`,
          `Sector ${i + 1}`,
          form.sectors[i],
          (text) => setForm({ ...form, sectors: form.sectors.map((s, at) => (at === i ? text : s)) as [string, string, string] }),
          problems.sectors[i],
        ),
      )}
      {isOff ? (
        <p className="py-1 leading-snug text-ink-mid">
          The sectors make {formatTime(made)}, not {formatTime(change.lapTimeMs!)}.
        </p>
      ) : null}
      <div className="flex items-center gap-3 py-1">
        <span aria-hidden="true" className="w-[7.2em] flex-none text-ink-dim">
          Kind
        </span>
        <Select label="Kind" hideLabel value={form.kind} options={LAP_KINDS.map((k) => ({ value: k, label: KIND_WORDS[k] }))} onChange={(kind) => setForm({ ...form, kind })} />
      </div>
      {problems.kind ? <p className="leading-snug text-lost">{problems.kind}</p> : null}
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="w-[7.2em] flex-none text-ink-dim">
          Valid
        </span>
        <Switch label="Valid" isOn={form.isValid} onChange={(isValid) => setForm({ ...form, isValid })} />
      </div>
      {refusal ? (
        <p role="alert" className="mt-1 leading-snug text-lost">
          {refusal}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="submit" disabled={isSaving} className={mainButtonClass}>
          {isSaving ? "Saving…" : "Save changes"}
        </button>
        <button type="button" disabled={isSaving} onClick={onCancel} className={buttonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
