"use client";

import { Select } from "@/components/workbench/select";
import { LEVELS, type LevelId } from "@/lib/workbench/levels";
import { cn } from "@/lib/utils";

interface LevelPickerProps {
  level: LevelId;
  onChange: (level: LevelId) => void;
  /** Shares its bar with a lot: the list stays until there is more room. */
  isCrowded?: boolean;
  className?: string;
}

/** How much to show: buttons where there is room for them, a list where there isn't. */
export function LevelPicker({ level, onChange, isCrowded = false, className }: LevelPickerProps) {
  return (
    <>
      <div role="group" aria-label="How much to show" className={cn("hidden h-8 flex-none rounded-well bg-background p-0.5 ring-1 ring-inset ring-panel-active", isCrowded ? "min-[1400px]:inline-flex" : "xl:inline-flex", className)}>
        {LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            title={l.description}
            aria-pressed={level === l.id}
            onClick={() => onChange(l.id)}
            className="press rounded-key px-3 font-medium text-ink-mid hover:text-ink aria-pressed:bg-panel-active aria-pressed:font-semibold aria-pressed:text-ink"
          >
            {l.name}
          </button>
        ))}
      </div>
      <Select
        label="How much to show"
        hideLabel
        className={cn(isCrowded ? "min-[1400px]:hidden" : "xl:hidden", className)}
        value={level}
        options={LEVELS.map((l) => ({ value: l.id, label: l.name }))}
        onChange={onChange}
      />
    </>
  );
}
