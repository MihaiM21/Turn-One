"use client";

import { Select } from "@/components/lap/select";
import { LEVELS, type LevelId } from "@/lib/workbench/levels";
import { cn } from "@/lib/utils";

/** How much to show: buttons where there is room for them, a list where there isn't. */
export function LevelPicker({ level, onChange, className }: { level: LevelId; onChange: (level: LevelId) => void; className?: string }) {
  return (
    <>
      <div role="group" aria-label="How much to show" className={cn("hidden h-[30px] flex-none rounded-[3px] bg-background p-0.5 ring-1 ring-inset ring-panel-active xl:inline-flex", className)}>
        {LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            title={l.description}
            aria-pressed={level === l.id}
            onClick={() => onChange(l.id)}
            className="rounded-[2px] px-3 font-semibold text-ink-mid transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-black"
          >
            {l.name}
          </button>
        ))}
      </div>
      <Select
        label="How much to show"
        hideLabel
        className={cn("xl:hidden", className)}
        value={level}
        options={LEVELS.map((l) => ({ value: l.id, label: l.name }))}
        onChange={onChange}
      />
    </>
  );
}
