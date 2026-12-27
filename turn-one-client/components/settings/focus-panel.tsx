"use client";

import { useState } from "react";

import { Panel } from "@/components/workbench/panel";
import { useFocus } from "@/hooks/use-focus";
import { FOCUSES, type FocusId } from "@/lib/focus";
import { cn } from "@/lib/utils";
import { SETTINGS_PANELS } from "@/lib/workbench/levels";

/** Changes the home page and the order of the menu. Nothing is hidden for good. */
export function FocusPanel() {
  const { focus, choose } = useFocus();
  const [saving, setSaving] = useState<FocusId | null>(null);
  const [failed, setFailed] = useState(false);

  async function pick(id: FocusId) {
    setSaving(id);
    setFailed(false);
    try {
      await choose(id);
    } catch {
      setFailed(true);
    }
    setSaving(null);
  }

  return (
    <Panel title={SETTINGS_PANELS.focus} className="flex-1">
      <div role="group" aria-label={SETTINGS_PANELS.focus} className="grid gap-2 px-edge pt-0.5 sm:grid-cols-3">
        {FOCUSES.map((f) => {
          const isOn = (saving ?? focus) === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={isOn}
              disabled={saving !== null}
              onClick={() => void pick(f.id)}
              className={cn("press flex flex-col rounded-card px-3.5 py-3 text-left", isOn ? "bg-panel-active shadow-[inset_0_0_0_1.5px_var(--ink)]" : "bg-panel hover:bg-panel-raised")}
            >
              <span className="block font-semibold text-ink">{f.name}</span>
              <span className="mt-0.5 block text-pretty text-sm leading-snug text-ink-mid">{f.text}</span>
            </button>
          );
        })}
      </div>
      <p role={failed ? "alert" : undefined} className={cn("px-edge py-2.5 leading-snug", failed ? "text-lost" : "text-ink-dim")}>
        {failed ? "That wasn’t saved. Try again." : "It sets your home page and the order of the menu. Everything stays in reach."}
      </p>
    </Panel>
  );
}
