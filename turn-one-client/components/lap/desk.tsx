"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { InBar } from "@/components/shell/shell-context";
import { useCommands } from "@/components/shell/commands";
import { LevelPicker } from "@/components/workbench/level-picker";
import { PanelsMenu } from "@/components/workbench/panels-menu";
import { usePanels } from "@/components/workbench/use-panels";
import { Workspace } from "@/components/workbench/workspace";
import { useIsWide } from "@/hooks/use-is-wide";
import { useLevel } from "@/hooks/use-level";
import { formatSigned } from "@/lib/lap/format";
import { createLapStore } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { chooseLevel } from "@/lib/level";
import { LEVELS, levelNamed, PANEL_IDS, PANEL_NAMES, type LevelId, type PanelId } from "@/lib/workbench/levels";
import { cn } from "@/lib/utils";

import { PanelFrame } from "./panel";
import { isCalm, PANELS, rearrange, steer, TEXT_SIZE, tracesHeight } from "./panels";
import { Transport } from "./transport";
import { LapContext, useLapState } from "./use-lap";

/** The newest value, for listeners that are added once. */
function useLatest<T>(value: T) {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  return latest;
}

function PanelArea({ level, children }: { level: LevelId; children: ReactNode }) {
  const traces = useLapState((s) => s.channels.length);
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-[5px] leading-snug", TEXT_SIZE[level])} style={{ "--traces": tracesHeight(traces) } as CSSProperties}>
      {children}
    </div>
  );
}

interface LapDeskProps {
  lap: LapView;
  /** Such as "Paul Ricard, lap 2". */
  title: string;
  /** What it is compared with. */
  against?: string;
}

/** A lap that fills the app: every panel can be opened, closed and resized, and stays that way. */
export function LapDesk({ lap, title, against }: LapDeskProps) {
  const level = useLevel();
  const isWide = useIsWide();
  const [store] = useState(() => createLapStore(lap, { level, isCalm }));
  const panels = usePanels("lap", level, levelNamed(level).layout, PANEL_IDS);
  useEffect(() => store.dispose, [store]);
  // Also when it is changed in another tab.
  useEffect(() => {
    if (store.get().level !== level) store.setLevel(level);
  }, [store, level]);

  const setLevel = (next: LevelId) => rearrange(() => chooseLevel(next));
  const toggle = (id: PanelId) => rearrange(() => panels.toggle(id));

  // One listener for the page: it always sees the newest of these.
  const actions = useLatest({ setLevel, toggle, open: panels.open });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (target.closest("input, select, textarea, [contenteditable], [role=menu], [role=dialog], [role=separator]")) return;
      const picked = LEVELS[Number(e.key) - 1];
      if (picked) actions.current.setLevel(picked.id);
      else if (e.key === " " && !target.closest("button, a")) store.togglePlay();
      else if (!steer(store, e.key)) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, actions]);

  const isOpen = panels.open.join();
  useCommands(
    useMemo(
      () => ({
        title: "On this lap",
        commands: [
          ...lap.corners.map((c) => ({
            title: `T${c.number}`,
            hint: `${formatSigned(c.lossS)} s`,
            words: `corner turn ${c.number}`,
            run: () => {
              if (store.get().corner !== c.number) store.pick(c.number);
            },
          })),
          ...PANEL_IDS.map((id) => ({
            title: PANEL_NAMES[id],
            hint: isOpen.split(",").includes(id) ? "Close panel" : "Open panel",
            words: "panel",
            run: () => actions.current.toggle(id),
          })),
          ...LEVELS.map((l, i) => ({ title: `${l.name} level`, hint: `Key ${i + 1}`, words: l.description, run: () => actions.current.setLevel(l.id) })),
        ],
      }),
      [lap, store, actions, isOpen],
    ),
  );

  const render = (id: PanelId) => {
    const { panel: Component, stacked } = PANELS[id];
    return (
      <PanelFrame key={id} onClose={panels.open.length > 1 ? () => toggle(id) : undefined}>
        <div style={{ viewTransitionName: `lap-${id}` }} className={cn("flex min-h-0 min-w-0 flex-1 flex-col max-stage:flex-none", stacked)}>
          <Component className="flex-1" />
        </div>
      </PanelFrame>
    );
  };

  return (
    <LapContext value={store}>
      <InBar>
        <h1 className="flex min-w-0 flex-1 items-baseline gap-2.5 px-1.5 max-stage:sr-only">
          <span className="truncate text-[17px] font-semibold text-ink">{title}</span>{" "}
          {against ? <span className="truncate text-ink-dim max-xl:hidden">{against}</span> : null}{" "}
          <span className={cn("flex-none font-figures text-base font-semibold", lap.gapS > 0 ? "text-lost" : "text-gained")}>{formatSigned(lap.gapS, 3)}</span>
        </h1>
        <LevelPicker level={level} onChange={setLevel} />
        <PanelsMenu
          names={PANEL_NAMES}
          ids={PANEL_IDS}
          open={panels.open}
          levelName={levelNamed(level).name}
          isChanged={panels.isChanged}
          onToggle={toggle}
          onReset={() => rearrange(panels.reset)}
          className="max-stage:mr-auto"
        />
      </InBar>
      <div data-desk className="flex flex-col bg-panel text-sm font-medium leading-normal text-ink tabular-nums stage:h-[calc(100dvh-50px)]">
        <p aria-hidden="true" className="flex items-baseline gap-2.5 px-3 pb-2.5 stage:hidden">
          <span className="font-semibold">{title}</span>
          <span className={cn("font-figures font-semibold", lap.gapS > 0 ? "text-lost" : "text-gained")}>{formatSigned(lap.gapS, 3)}</span>
        </p>
        <PanelArea level={level}>
          {isWide ? <Workspace layout={panels.layout} arrangement={`${level}-${panels.arrangement}`} render={render} onResize={panels.resize} /> : panels.open.map(render)}
        </PanelArea>
        <Transport className="max-stage:sticky max-stage:bottom-[calc(54px+env(safe-area-inset-bottom))] max-stage:z-10 max-stage:bg-panel" />
      </div>
    </LapContext>
  );
}
