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
import { createLapStore, type TraceAxis } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { chooseLevel } from "@/lib/level";
import { EXTRA_PANEL_IDS, LEVELS, levelNamed, PANEL_IDS, PANEL_NAMES, type ExtraPanelId, type LevelId, type PanelId } from "@/lib/workbench/levels";
import { cn } from "@/lib/utils";

import { PanelFrame } from "./panel";
import { isCalm, PANELS, rearrange, steer, TEXT_SIZE, tracesHeight } from "./panels";
import { LapActionsContext, type LapActions } from "./tables";
import { TracesPanel } from "./traces-panel";
import { Transport } from "./transport";
import { LapContext, useLapState } from "./use-lap";

const isExtra = (id: PanelId): id is ExtraPanelId => (EXTRA_PANEL_IDS as readonly PanelId[]).includes(id);

/** The newest value, for listeners that are added once. */
function useLatest<T>(value: T) {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  return latest;
}

/** How far apart the two laps are at the line. */
export function LapGap({ lap }: { lap: LapView }) {
  if (lap.refNumber === null) return null;
  return <span className={cn("flex-none px-1 font-figures text-base font-semibold", lap.gapS > 0 ? "text-lost" : "text-gained")}>{formatSigned(lap.gapS, 3)}</span>;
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
  /** The bar's left side: which lap this is. On a phone it stands above the panels. */
  head: ReactNode;
  /** After the panels menu. */
  menu?: ReactNode;
  /** Arrangements of panels are kept under this name. */
  page?: string;
  extras?: Partial<Record<ExtraPanelId, ReactNode>>;
  /** Where to open, metres. */
  at?: number | null;
  /** The picked corner's slowest point, or null for the whole lap. */
  onAt?: (at: number | null) => void;
  axis?: TraceAxis;
  onAxis?: (axis: TraceAxis) => void;
  /** More laps to pick from in the lap table. */
  actions?: LapActions;
}

/** A lap that fills the app: every panel can be opened, closed and resized, and stays that way. */
export function LapDesk({ lap, head, menu, page = "lap", extras, at = null, onAt, axis = "distance", onAxis, actions }: LapDeskProps) {
  const level = useLevel();
  const isWide = useIsWide();
  const [store] = useState(() => createLapStore(lap, { level, axis, at, isCalm }));
  const hasExtras = extras !== undefined;
  const ids = useMemo(() => PANEL_IDS.filter((id) => hasExtras || !isExtra(id)), [hasExtras]);
  const panels = usePanels(page, level, levelNamed(level).layout, ids);
  useEffect(() => store.dispose, [store]);
  // Also when it is changed in another tab.
  useEffect(() => {
    if (store.get().level !== level) store.setLevel(level);
  }, [store, level]);

  useEffect(() => {
    if (store.get().axis !== axis) store.set({ axis });
  }, [store, axis]);
  const tellAt = useLatest(onAt);
  useEffect(
    () =>
      store.subscribe((before) => {
        const { corner } = store.get();
        if (corner !== before.corner) tellAt.current?.(lap.corners.find((c) => c.number === corner)?.apexM ?? null);
      }),
    [store, lap, tellAt],
  );

  const setLevel = (next: LevelId) => rearrange(() => chooseLevel(next));
  const toggle = (id: PanelId) => rearrange(() => panels.toggle(id));

  // One listener for the page: it always sees the newest of these.
  const latest = useLatest({ setLevel, toggle, open: panels.open });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (target.closest("input, select, textarea, [contenteditable], [role=menu], [role=dialog], [role=separator]")) return;
      const picked = LEVELS[Number(e.key) - 1];
      if (picked) latest.current.setLevel(picked.id);
      else if (e.key === " " && !target.closest("button, a")) store.togglePlay();
      else if (!steer(store, e.key)) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, latest]);

  const isOpen = panels.open.join();
  useCommands(
    useMemo(
      () => ({
        title: "On this lap",
        commands: [
          ...lap.corners.map((c) => ({
            title: c.place ? `${c.name}, ${c.place}` : c.name,
            hint: lap.refNumber === null ? `${c.minSpeed} km/h` : `${formatSigned(c.lossS)} s`,
            words: `corner turn ${c.name.slice(1)}`,
            run: () => {
              if (store.get().corner !== c.number) store.pick(c.number);
            },
          })),
          ...ids.map((id) => ({
            title: PANEL_NAMES[id],
            hint: isOpen.split(",").includes(id) ? "Close panel" : "Open panel",
            words: "panel",
            run: () => latest.current.toggle(id),
          })),
          ...LEVELS.map((l, i) => ({ title: `${l.name} level`, hint: `Key ${i + 1}`, words: l.description, run: () => latest.current.setLevel(l.id) })),
        ],
      }),
      [lap, store, latest, isOpen, ids],
    ),
  );

  const contents = (id: PanelId) => {
    if (isExtra(id)) return { stacked: undefined, node: extras?.[id] };
    const { panel: Component, stacked } = PANELS[id];
    return { stacked, node: id === "traces" ? <TracesPanel className="flex-1" onAxis={onAxis} /> : <Component className="flex-1" /> };
  };
  const render = (id: PanelId) => {
    const { stacked, node } = contents(id);
    return (
      <PanelFrame key={id} onClose={panels.open.length > 1 ? () => toggle(id) : undefined}>
        <div style={{ viewTransitionName: `lap-${id}` }} className={cn("flex min-h-0 min-w-0 flex-1 flex-col max-stage:flex-none", stacked)}>
          {node}
        </div>
      </PanelFrame>
    );
  };

  return (
    <LapContext value={store}>
      <InBar>
        {isWide ? head : null}
        <LevelPicker level={level} onChange={setLevel} isCrowded={menu !== undefined} />
        <PanelsMenu
          names={PANEL_NAMES}
          ids={ids}
          open={panels.open}
          levelName={levelNamed(level).name}
          isChanged={panels.isChanged}
          onToggle={toggle}
          onReset={() => rearrange(panels.reset)}
        />
        {menu}
      </InBar>
      <LapActionsContext value={actions ?? null}>
      <div data-desk className="flex flex-col bg-panel text-sm font-medium leading-normal text-ink tabular-nums stage:h-[calc(100dvh-50px)]">
        {isWide ? null : <div className="px-2 pb-2.5">{head}</div>}
        <PanelArea level={level}>
          {isWide ? <Workspace layout={panels.layout} arrangement={`${level}-${panels.arrangement}`} render={render} onResize={panels.resize} /> : panels.open.map(render)}
        </PanelArea>
        <Transport hasSteps className="max-stage:sticky max-stage:bottom-[calc(54px+env(safe-area-inset-bottom))] max-stage:z-10 max-stage:bg-panel" />
      </div>
      </LapActionsContext>
    </LapContext>
  );
}
