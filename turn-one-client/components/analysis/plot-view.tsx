"use client";

import { useState } from "react";

import { PanelNote, toolClass } from "@/components/workbench/panel";
import type { SimPlotContext, SimPlotDefinition } from "@/lib/simracing/plot-catalog";

/** One of the other ways to draw the picked laps, with what it shows and how to read it. */
export function PlotView({ plot, ctx }: { plot: SimPlotDefinition; ctx: SimPlotContext }) {
  const [isExplained, setExplained] = useState(false);
  const { what, howToRead, lookFor } = plot.explainer;
  return (
    <>
      <PanelNote>{plot.description}</PanelNote>
      <div className="px-1 pb-2">
        <button type="button" className={toolClass} aria-expanded={isExplained} onClick={() => setExplained(!isExplained)}>
          How to read it
        </button>
      </div>
      {isExplained ? (
        <div className="max-w-[62ch] space-y-1.5 px-edge pb-3 leading-snug text-ink-mid">
          <p>{what}</p>
          <p>{howToRead}</p>
          <ul className="list-disc space-y-0.5 pl-4">
            {lookFor.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {plot.isEmpty?.(ctx) ? <PanelNote>These laps don’t have what this needs. Pick other laps.</PanelNote> : <div className="px-edge pb-3">{plot.render(ctx)}</div>}
    </>
  );
}
