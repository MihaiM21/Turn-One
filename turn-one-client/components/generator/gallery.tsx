"use client";

import { useEffect, useRef, useState } from "react";

import { SearchField } from "@/components/workbench/field";
import { groupPlots } from "@/lib/generator/setup";
import type { PlotDefinition } from "@/lib/plots/types";
import { cn } from "@/lib/utils";

import { Sketch } from "./sketch";

interface GalleryProps {
  plots: PlotDefinition[];
  picked: string;
  onPick: (key: string) => void;
  /** Needs a plan the driver doesn't have. */
  isLocked: (plot: PlotDefinition) => boolean;
}

/** Every plot by its shape: you know what you want when you see it. */
export function Gallery({ plots, picked, onPick, isLocked }: GalleryProps) {
  const [query, setQuery] = useState("");
  const groups = groupPlots(plots, query);

  // A link can ask for one that is further down.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tile = list.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!tile || !list.current) return;
    const box = list.current.getBoundingClientRect();
    const at = tile.getBoundingClientRect();
    if (at.bottom > box.bottom) list.current.scrollTop += at.top - box.top - box.height / 3;
    if (at.right > box.right) list.current.scrollLeft += at.left - box.left - 24;
  }, []);
  return (
    <section aria-label="Plots" className="screen flex min-h-0 min-w-0 flex-col">
      <div className="flex h-14 flex-none items-center gap-3 pl-edge pr-3">
        <h2 className="font-semibold text-ink">Plots</h2>
        <SearchField label="Search plots" placeholder={`Search ${plots.length} plots`} value={query} onChange={(e) => setQuery(e.target.value)} className="ml-auto w-[190px]" />
      </div>
      <div ref={list} className="flex min-h-0 gap-4 overflow-auto px-edge pb-4 [scrollbar-color:var(--panel-edge)_transparent] [scrollbar-width:thin] stage:flex-1 stage:flex-col stage:gap-5">
        {groups.length ? null : <p className="text-ink-mid">No plot by that name.</p>}
        {groups.map((group) => (
          <section key={group.category} aria-label={group.category} className="max-stage:flex-none">
            <h3 className="pb-2 text-fine font-medium text-ink-dim">{group.category}</h3>
            <ul className="gap-2.5 max-stage:flex stage:grid stage:grid-cols-[repeat(auto-fill,minmax(138px,1fr))]">
              {group.plots.map((plot) => {
                const isPicked = plot.key === picked;
                const isClosed = isLocked(plot);
                return (
                  <li key={plot.key} className="max-stage:w-[148px]">
                    <button
                      type="button"
                      aria-pressed={isPicked}
                      title={plot.description}
                      onClick={() => onPick(plot.key)}
                      className={cn(
                        "press group/plot flex h-full w-full flex-col rounded-card p-1.5 text-left",
                        isPicked ? "bg-panel-active shadow-[inset_0_0_0_1.5px_var(--ink)]" : "bg-panel hover:bg-panel-raised",
                      )}
                    >
                      <span className="relative block rounded-key bg-background">
                        <Sketch plot={plot.key} className={cn("block w-full transition-opacity", isClosed ? "opacity-35 group-hover/plot:opacity-60" : !isPicked && "opacity-80 group-hover/plot:opacity-100")} />
                        {isClosed ? <span className="absolute right-1 top-1 rounded-chip bg-panel-edge px-1.5 text-xs font-semibold text-ink">Pro</span> : null}
                      </span>
                      <span className={cn("block px-1 pb-0.5 pt-1.5 text-fine leading-tight", isPicked ? "font-semibold text-ink" : "font-medium text-ink-mid group-hover/plot:text-ink")}>{plot.title}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
