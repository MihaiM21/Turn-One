"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import { useCommands } from "@/components/shell/commands";
import { isCalm } from "@/components/workbench/arrange";
import { Desk } from "@/components/workbench/desk";
import { useLatest } from "@/hooks/use-latest";
import { useLevel } from "@/hooks/use-level";
import { useUnits } from "@/hooks/use-units";
import { formatSigned } from "@/lib/lap/format";
import { createLapStore, type TraceAxis } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { withUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import type { Layout } from "@/lib/workbench/layout";
import { EXTRA_PANEL_IDS, LEVELS, PANEL_IDS, PANEL_NAMES, type ExtraPanelId, type LevelId, type PanelId } from "@/lib/workbench/levels";

import { PANELS, steer, tracesHeight } from "./panels";
import { LapActionsContext, type LapActions } from "./tables";
import { TracesPanel } from "./traces-panel";
import { Transport } from "./transport";
import { LapContext } from "./use-lap";

const isExtra = (id: PanelId): id is ExtraPanelId => (EXTRA_PANEL_IDS as readonly PanelId[]).includes(id);

/** How far apart the two laps are at the line. */
export function LapGap({ lap }: { lap: LapView }) {
  if (lap.refNumber === null) return null;
  return <span className={cn("flex-none px-1 font-figures text-base font-semibold", lap.gapS > 0 ? "text-lost" : "text-gained")}>{formatSigned(lap.gapS, 3)}</span>;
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

const LAYOUTS = Object.fromEntries(LEVELS.map((l) => [l.id, l.layout])) as Record<LevelId, Layout<PanelId>>;

/** A lap that fills the app, with the keys and the transport that go with it. */
export function LapDesk({ lap, head, menu, page = "lap", extras, at = null, onAt, axis = "distance", onAxis, actions }: LapDeskProps) {
  const level = useLevel();
  const [store] = useState(() => createLapStore(lap, { level, axis, at, isCalm }));
  const hasExtras = extras !== undefined;
  const ids = useMemo(() => PANEL_IDS.filter((id) => hasExtras || !isExtra(id)), [hasExtras]);
  const traces = useSyncExternalStore(store.subscribe, () => store.get().channels.length);
  useEffect(() => store.dispose, [store]);
  // Also when it is changed in another tab.
  useEffect(() => {
    if (store.get().level !== level) store.setLevel(level);
  }, [store, level]);
  useEffect(() => {
    if (store.get().axis !== axis) store.set({ axis });
  }, [store, axis]);

  const { speed } = useUnits();
  const tellAt = useLatest(onAt);
  useEffect(
    () =>
      store.subscribe((before) => {
        const { corner } = store.get();
        if (corner !== before.corner) tellAt.current?.(lap.corners.find((c) => c.number === corner)?.apexM ?? null);
      }),
    [store, lap, tellAt],
  );

  useCommands(
    useMemo(
      () => ({
        title: "On this lap",
        commands: lap.corners.map((c) => ({
          title: c.place ? `${c.name}, ${c.place}` : c.name,
          hint: lap.refNumber === null ? withUnit(speed, c.minSpeed) : `${formatSigned(c.lossS)} s`,
          words: `corner turn ${c.name.slice(1)}`,
          run: () => {
            if (store.get().corner !== c.number) store.pick(c.number);
          },
        })),
      }),
      [lap, store, speed],
    ),
    { isFirst: true },
  );

  const panel = (id: PanelId) => {
    if (isExtra(id)) return { node: extras?.[id] };
    const { panel: Component, stacked } = PANELS[id];
    return { stacked, node: id === "traces" ? <TracesPanel className="flex-1" onAxis={onAxis} /> : <Component className="flex-1" /> };
  };

  return (
    <LapContext value={store}>
      <LapActionsContext value={actions ?? null}>
        <Desk
          page={page}
          ids={ids}
          names={PANEL_NAMES}
          layouts={LAYOUTS}
          panel={panel}
          head={head}
          menu={menu}
          foot={<Transport hasSteps className="max-stage:sticky max-stage:bottom-[calc(54px+env(safe-area-inset-bottom))] max-stage:z-10 max-stage:bg-panel" />}
          onKey={(e) => {
            if (e.key !== " ") return steer(store, e.key);
            // A button that has the focus gets the space bar itself.
            if ((e.target as HTMLElement).closest("button, a")) return false;
            store.togglePlay();
            return true;
          }}
          style={{ "--traces": tracesHeight(traces) } as CSSProperties}
        />
      </LapActionsContext>
    </LapContext>
  );
}
