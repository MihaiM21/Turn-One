"use client";

import { useState } from "react";

import { SearchField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { groupPlots } from "@/lib/generator/setup";
import type { PlotDefinition } from "@/lib/plots/types";
import { cn } from "@/lib/utils";
import { GENERATOR_PANELS } from "@/lib/workbench/levels";

interface PlotPanelProps {
  plots: PlotDefinition[];
  picked: string;
  onPick: (key: string) => void;
  /** A quiet word beside a plot, such as "Pro". */
  mark?: (plot: PlotDefinition) => string | null;
}

/** Every plot there is to make. */
export function PlotPanel({ plots, picked, onPick, mark }: PlotPanelProps) {
  const [query, setQuery] = useState("");
  const groups = groupPlots(plots, query);
  return (
    <Panel
      title={GENERATOR_PANELS.plot}
      className="flex-1"
      tools={<SearchField label="Search plots" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="w-[120px]" />}
    >
      {groups.length ? null : <PanelNote>No plot by that name.</PanelNote>}
      {groups.map((group) => (
        <section key={group.category} aria-label={group.category} className="pb-2">
          <h4 className="px-edge py-1 font-medium text-ink-dim">{group.category}</h4>
          <ul>
            {group.plots.map((plot) => {
              const isPicked = plot.key === picked;
              const word = mark?.(plot);
              return (
                <li key={plot.key}>
                  <button
                    type="button"
                    aria-pressed={isPicked}
                    title={plot.description}
                    onClick={() => onPick(plot.key)}
                    className={cn("block w-full px-edge min-h-11 py-1.5 text-left -outline-offset-2 lg:min-h-7 lg:py-1", isPicked ? "bg-panel-raised" : "hover:bg-panel")}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn(isPicked ? "font-semibold text-ink" : "text-ink-mid")}>{plot.title}</span>
                      {word ? <span className="flex-none text-ink-dim">{word}</span> : null}
                    </span>
                    {isPicked ? <span className="mt-0.5 block text-pretty leading-snug text-ink-dim">{plot.description}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Panel>
  );
}
