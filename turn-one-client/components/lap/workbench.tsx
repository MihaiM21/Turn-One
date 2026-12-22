"use client";

import { useEffect, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { LEVELS, levelNamed, type Layout, type LevelId, type PanelId } from "@/lib/lap/levels";
import { createLapStore, type LapStore } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { cn } from "@/lib/utils";

import { GripPanel } from "./grip-panel";
import { LossesPanel } from "./losses-panel";
import { Select } from "./select";
import { BrakingPanel, CornersPanel, LapsPanel } from "./tables";
import { TracesPanel } from "./traces-panel";
import { TrackPanel } from "./track-panel";
import { Transport } from "./transport";
import { LapContext, useLapState, useLapStore } from "./use-lap";
import { GearsPanel, PedalsPanel } from "./use-panels";

/** Each panel, and the height a drawing gets when panels are stacked on a phone. Traces grow with their number. */
const PANELS: Record<PanelId, { panel: ComponentType<{ className?: string }>; stacked?: string }> = {
  losses: { panel: LossesPanel },
  track: { panel: TrackPanel, stacked: "max-stage:h-[300px]" },
  traces: { panel: TracesPanel, stacked: "max-stage:h-(--traces)" },
  corners: { panel: CornersPanel },
  laps: { panel: LapsPanel },
  pedals: { panel: PedalsPanel },
  gears: { panel: GearsPanel },
  grip: { panel: GripPanel, stacked: "max-stage:h-[280px]" },
  braking: { panel: BrakingPanel },
};

const calmQuery = "(prefers-reduced-motion: reduce)";
const isCalm = () => window.matchMedia(calmQuery).matches;

/** Panels that keep their place glide to it when the level changes. */
function changeLevel(store: LapStore, level: LevelId) {
  const change = () => flushSync(() => store.setLevel(level));
  if (!document.startViewTransition || isCalm() || document.hidden) return change();
  document.startViewTransition(change);
}

function Panels({ layout, share = 1 }: { layout: Layout; share?: number }) {
  const traces = useLapState((s) => s.channels.length);
  const style = { "--share": share, "--traces": `${270 + traces * 44}px` } as CSSProperties;
  if (typeof layout === "string") {
    const { panel: Component, stacked } = PANELS[layout];
    return (
      <div style={{ ...style, viewTransitionName: `lap-${layout}` }} className={cn("flex min-h-0 min-w-0 flex-col stage:grow-(--share) stage:basis-0", stacked)}>
        <Component className="flex-1" />
      </div>
    );
  }
  return (
    <div style={style} className={cn("flex min-h-0 min-w-0 flex-col gap-[5px] stage:grow-(--share) stage:basis-0", layout.split === "row" && "stage:flex-row")}>
      {layout.parts.map((part, i) => (
        <Panels key={typeof part.layout === "string" ? part.layout : i} layout={part.layout} share={part.share} />
      ))}
    </div>
  );
}

const TEXT_SIZE: Record<LevelId, string> = { new: "text-[15px]", intermediate: "text-sm", advanced: "text-[13.5px]", expert: "text-[13px]" };

function LevelPicker() {
  const store = useLapStore();
  const level = useLapState((s) => s.level);
  return (
    <>
      <div role="group" aria-label="How much to show" className="ml-auto hidden h-[30px] rounded-[3px] bg-background p-0.5 ring-1 ring-inset ring-panel-active xl:inline-flex">
        {LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            aria-pressed={level === l.id}
            onClick={() => changeLevel(store, l.id)}
            className="rounded-[2px] px-3 font-semibold text-ink-mid transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-black"
          >
            {l.name}
          </button>
        ))}
      </div>
      <Select
        label="How much to show"
        hideLabel
        className="ml-auto xl:hidden"
        value={level}
        options={LEVELS.map((l) => ({ value: l.id, label: l.name }))}
        onChange={(id) => changeLevel(store, id)}
      />
    </>
  );
}

function Body() {
  const level = useLapState((s) => s.level);
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col leading-snug", TEXT_SIZE[level])}>
      <Panels layout={levelNamed(level).layout} />
    </div>
  );
}

/**
 * One lap against another in panels that share a cursor: point at one and the others follow. The level only
 * decides which panels and traces are there to begin with.
 */
export function LapWorkbench({ lap, title, className }: { lap: LapView; title: ReactNode; className?: string }) {
  const [store] = useState(() => createLapStore(lap, { isCalm }));
  useEffect(() => store.dispose, [store]);
  return (
    <LapContext value={store}>
      <div
        className={cn("flex flex-col bg-panel text-sm leading-normal text-ink tabular-nums", className)}
        onKeyDown={(e) => {
          // Arrow keys walk through the corners, except in a control that needs them itself.
          if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test((e.target as HTMLElement).tagName)) return;
          if (e.key === "ArrowRight") store.step(1);
          else if (e.key === "ArrowLeft") store.step(-1);
          else if (e.key === "Escape" && store.get().corner) store.pick(store.get().corner);
          else return;
          e.preventDefault();
        }}
      >
        <div className="flex h-[50px] flex-none items-center gap-2.5 pl-3.5 pr-2.5">
          <p className="text-ink-mid max-stage:line-clamp-2 max-stage:text-[13px] max-stage:leading-tight stage:truncate">{title}</p>
          <LevelPicker />
        </div>
        <Body />
        <Transport />
      </div>
    </LapContext>
  );
}
