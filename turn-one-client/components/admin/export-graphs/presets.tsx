"use client";

import { useState } from "react";

import { buttonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { fieldClass } from "@/components/workbench/field";
import { PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { createPreset, deletePreset, listPresets } from "@/lib/export/export-presets";
import { cn } from "@/lib/utils";
import type { ExportPreset, ExportSessionType, OutputSizeKey } from "@/types/export-types";

import type { Status } from "./use-export";

interface PresetsProps {
  sessionType: ExportSessionType;
  chartKeys: string[];
  outputSizes: OutputSizeKey[];
  onApply: (preset: ExportPreset) => void;
}

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

/** The queue and the sizes, kept under a name for the next race. */
export function Presets({ sessionType, chartKeys, outputSizes, onApply }: PresetsProps) {
  const [isOpen, setOpen] = useState(false);
  const { data, error, isStale, reload } = useAnswer(isOpen ? `presets-${sessionType}` : null, () => listPresets(sessionType));
  const [name, setName] = useState("");
  const [isSaving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [leaving, setLeaving] = useState<ExportPreset | null>(null);
  const kind = sessionType.toLowerCase();

  const save = async () => {
    setSaving(true);
    setStatus(null);
    try {
      await createPreset({ name: name.trim(), sessionType, chartKeys, outputSizes });
      setStatus({ text: `Saved “${name.trim()}”.`, isProblem: false });
      setName("");
      reload();
    } catch (e) {
      setStatus({ text: `The preset wasn’t saved. ${String(e)}`, isProblem: true });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (preset: ExportPreset) => {
    setStatus(null);
    try {
      await deletePreset(preset.id);
      setStatus({ text: `Deleted “${preset.name}”.`, isProblem: false });
      reload();
    } catch (e) {
      setStatus({ text: `The preset wasn’t deleted. ${String(e)}`, isProblem: true });
    }
  };

  return (
    <div className="border-t border-panel-line">
      <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} className="flex h-10 w-full items-center justify-between px-3 text-left font-semibold hover:bg-[#151515] lg:h-9">
        Presets for {kind}
        <span aria-hidden="true" className="text-ink-dim">{isOpen ? "▴" : "▾"}</span>
      </button>
      {isOpen ? (
        <div className="pb-2.5">
          <form
            className="flex flex-wrap gap-1.5 px-edge pb-2"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name of the preset" aria-label="Name of the preset" className={cn(fieldClass, "h-10 flex-1 basis-[140px] lg:h-8")} />
            <button type="submit" disabled={isSaving || !name.trim()} className={buttonClass}>
              {isSaving ? "Saving …" : "Save"}
            </button>
          </form>
          <p className="px-edge pb-2 text-ink-dim">
            Keeps {plural(chartKeys.length, "queued chart")} and {plural(outputSizes.length, "size")}.
          </p>
          {status ? (
            <p role={status.isProblem ? "alert" : "status"} className={cn("px-edge pb-2 leading-snug", status.isProblem ? "text-lost" : "text-ink-mid")}>
              {status.text}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="px-edge leading-snug text-lost">
              The presets didn’t load. Close this and open it again.
            </p>
          ) : isStale || !data ? (
            <PanelNote>Loading presets …</PanelNote>
          ) : data.length ? (
            <ul>
              {data.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-panel-line px-edge py-1.5">
                  <span className="min-w-0 flex-1 basis-[120px]">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-ink-dim">
                      {plural(p.chartKeys.length, "chart")}, {plural(p.outputSizes.length, "size")}
                    </span>
                  </span>
                  <span className="flex gap-1.5">
                    <button type="button" aria-label={`Use ${p.name}`} onClick={() => onApply(p)} className={buttonClass}>
                      Use
                    </button>
                    <button type="button" aria-label={`Delete ${p.name}`} onClick={() => setLeaving(p)} className={buttonClass}>
                      Delete
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <PanelNote>No presets yet.</PanelNote>
          )}
        </div>
      ) : null}
      <Confirm
        isOpen={leaving !== null}
        onOpenChange={(open) => !open && setLeaving(null)}
        title={`Delete “${leaving?.name}”?`}
        text="The preset is gone for every admin. No chart or picture is touched."
        action="Delete it"
        onConfirm={() => leaving && void remove(leaving)}
      />
    </div>
  );
}
