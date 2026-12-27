"use client";

import type { ReactNode } from "react";

import { rearrange } from "@/components/workbench/arrange";
import { None } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useLevel } from "@/hooks/use-level";
import { chooseLevel } from "@/lib/level";
import { cn } from "@/lib/utils";
import { panelsOf } from "@/lib/workbench/layout";
import { EXTRA_PANEL_IDS, LEVELS, PANEL_IDS, PANEL_NAMES, SETTINGS_PANELS, type LapPanelId, type LevelId } from "@/lib/workbench/levels";

const LAP_PANELS = PANEL_IDS.filter((id): id is LapPanelId => !(EXTRA_PANEL_IDS as readonly string[]).includes(id));

/** The four levels side by side, and what each one opens in a lap. */
export function LevelPanel({ sketches }: { sketches: Record<LevelId, ReactNode> }) {
  const level = useLevel();
  return (
    <Panel title={SETTINGS_PANELS.level} className="flex-1">
      <PanelNote>A level opens a set of panels on every page. You can open or close any panel from there. All of it is free for your own laps.</PanelNote>
      <ul className="grid grid-cols-2 gap-2.5 px-edge pb-4 @[640px]:grid-cols-4">
        {LEVELS.map(({ id, name, description }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === level}
              onClick={() => rearrange(() => chooseLevel(id))}
              className="flex h-full w-full flex-col rounded bg-[#161616] p-2 text-left transition-colors hover:bg-panel-raised aria-pressed:bg-panel-active aria-pressed:shadow-[inset_0_0_0_2px_var(--color-ink)]"
            >
              {sketches[id]}
              <span className="mb-px mt-2 block text-base font-semibold text-ink">{name}</span>
              <span className="block text-pretty leading-snug text-ink-mid">{description}</span>
            </button>
          </li>
        ))}
      </ul>
      <table className="w-full border-collapse font-figures">
        <thead>
          <tr className="text-[0.94em] text-ink-dim">
            <th scope="col" className="pb-2 pl-edge text-left font-medium">
              In a lap
            </th>
            {LEVELS.map((l) => (
              <th key={l.id} scope="col" className={cn("pb-2 pr-edge text-right font-medium", l.id === level && "text-ink")}>
                {l.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {LAP_PANELS.map((panel) => (
            <tr key={panel}>
              <th scope="row" className="h-[var(--row,32px)] border-t border-panel-line pl-edge text-left font-semibold">
                {PANEL_NAMES[panel]}
              </th>
              {LEVELS.map((l) => (
                <td key={l.id} className="border-t border-panel-line pr-edge text-right">
                  {panelsOf(l.layout).includes(panel) ? <span role="img" aria-label="Open" className="inline-block size-[9px] rounded-full bg-ink" /> : <None />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
