"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { isCalm, rearrange, TEXT_SIZE } from "@/components/workbench/arrange";
import { LevelPicker } from "@/components/workbench/level-picker";
import { createLapStore } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import type { Layout } from "@/lib/workbench/layout";
import { levelNamed, type LapPanelId } from "@/lib/workbench/levels";
import { cn } from "@/lib/utils";

import { PANELS, steer, tracesHeight } from "./panels";
import { Transport } from "./transport";
import { LapContext, useLapState, useLapStore } from "./use-lap";

function Panels({ layout, share = 1 }: { layout: Layout<LapPanelId>; share?: number }) {
  const traces = useLapState((s) => s.channels.length);
  const style = { "--share": share, "--traces": tracesHeight(traces) } as CSSProperties;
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

function Head({ title }: { title: ReactNode }) {
  const store = useLapStore();
  const level = useLapState((s) => s.level);
  return (
    <div className="flex h-[50px] flex-none items-center gap-2.5 pl-3.5 pr-2.5">
      <p className="text-ink-mid max-stage:line-clamp-2 max-stage:text-[13px] max-stage:leading-tight stage:truncate">{title}</p>
      <LevelPicker level={level} onChange={(id) => rearrange(() => store.setLevel(id))} className="ml-auto" />
    </div>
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
 * decides which panels and traces are there to begin with. The app has the same with edges to drag: `LapDesk`.
 */
export function LapWorkbench({ lap, title, className }: { lap: LapView; title: ReactNode; className?: string }) {
  const [store] = useState(() => createLapStore(lap, { isCalm }));
  useEffect(() => store.dispose, [store]);
  return (
    <LapContext value={store}>
      <div
        className={cn("flex flex-col bg-panel text-sm leading-normal text-ink tabular-nums", className)}
        onKeyDown={(e) => {
          // A control that needs the arrow keys itself keeps them.
          if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test((e.target as HTMLElement).tagName)) return;
          if (steer(store, e.key)) e.preventDefault();
        }}
      >
        <Head title={title} />
        <Body />
        <Transport />
      </div>
    </LapContext>
  );
}
