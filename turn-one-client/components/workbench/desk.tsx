"use client";

import { useEffect, useMemo, type CSSProperties, type ReactNode } from "react";

import { barKey, barWell } from "@/components/shell/bar";
import { useCommands } from "@/components/shell/commands";
import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { useIsWide } from "@/hooks/use-is-wide";
import { useLatest } from "@/hooks/use-latest";
import { useLevel } from "@/hooks/use-level";
import { chooseLevel } from "@/lib/level";
import type { Layout } from "@/lib/workbench/layout";
import { LEVELS, levelNamed, type LevelId } from "@/lib/workbench/levels";
import { cn } from "@/lib/utils";

import { rearrange, TEXT_SIZE } from "./arrange";
import { LevelPicker } from "./level-picker";
import { PanelFrame } from "./panel";
import { PanelsMenu } from "./panels-menu";
import { usePanels } from "./use-panels";
import { Workspace } from "./workspace";

interface DeskProps<Id extends string> {
  /** Arrangements of panels are kept under this name. */
  page: string;
  /** Every panel the page has, in the order of the menu. Keep it the same object between renders. */
  ids: readonly Id[];
  names: Record<Id, string>;
  /** What each level opens. */
  layouts: Record<LevelId, Layout<Id>>;
  /** A panel's contents, and the height a drawing gets when panels are stacked on a phone. */
  panel: (id: Id) => { node: ReactNode; stacked?: string };
  /** The bar's left side, above the panels on a phone. The page's name and tabs when it isn't given. */
  head?: ReactNode;
  /** After the panels menu. */
  menu?: ReactNode;
  /** The bar has a lot in it: the levels become a list sooner. */
  isCrowded?: boolean;
  /** False where there is nothing more or less to show: no levels in the bar. */
  hasLevels?: boolean;
  /** A line above the panels. */
  notice?: ReactNode;
  /** Stays below the panels. */
  foot?: ReactNode;
  /** The panel a link asks for: opened when the driver had closed it. */
  asked?: Id | null;
  /** The page's own keys. True when it was one of them. */
  onKey?: (e: KeyboardEvent) => boolean;
  style?: CSSProperties;
}

/** An app page made of panels: every one can be opened, closed and resized at any level, and stays that way. */
export function Desk<Id extends string>({ page, ids, names, layouts, panel, head = <PageHead isTitle />, menu, isCrowded = menu !== undefined, hasLevels = true, notice, foot, asked, onKey, style }: DeskProps<Id>) {
  const level = useLevel();
  const isWide = useIsWide();
  const panels = usePanels(page, level, layouts[level], ids);
  const setLevel = (next: LevelId) => rearrange(() => chooseLevel(next));
  const toggle = (id: Id) => rearrange(() => panels.toggle(id));

  // One listener for the page: it always sees the newest of these.
  const latest = useLatest({ setLevel, toggle, onKey, open: panels.open, hasLevels });
  useEffect(() => {
    if (asked && !latest.current.open.includes(asked)) latest.current.toggle(asked);
  }, [asked, latest]);
  useEffect(() => {
    const listen = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest("input, select, textarea, [contenteditable], [role=menu], [role=dialog], [role=alertdialog], [role=separator]")) return;
      const picked = latest.current.hasLevels ? LEVELS[Number(e.key) - 1] : undefined;
      if (picked) latest.current.setLevel(picked.id);
      else if (!latest.current.onKey?.(e)) return;
      e.preventDefault();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [latest]);

  const open = panels.open.join();
  useCommands(
    useMemo(
      () => ({
        title: "Panels",
        commands: [
          ...ids.map((id) => ({
            title: names[id],
            hint: open.split(",").includes(id) ? "Close panel" : "Open panel",
            words: "panel",
            run: () => latest.current.toggle(id),
          })),
          ...(hasLevels ? LEVELS : []).map((l, i) => ({ title: `${l.name} level`, hint: `Key ${i + 1}`, words: l.description, run: () => latest.current.setLevel(l.id) })),
        ],
      }),
      [ids, names, open, latest, hasLevels],
    ),
  );

  const render = (id: Id) => {
    const { node, stacked } = panel(id);
    return (
      <PanelFrame key={id} onClose={panels.open.length > 1 ? () => toggle(id) : undefined}>
        <div style={{ viewTransitionName: `panel-${id}` }} className={cn("flex min-h-0 min-w-0 flex-1 flex-col max-stage:flex-none", stacked)}>
          {node}
        </div>
      </PanelFrame>
    );
  };

  return (
    <>
      <InBar>
        {isWide ? head : null}
        {hasLevels ? <LevelPicker level={level} onChange={setLevel} isCrowded={isCrowded} className={barWell} /> : null}
        <PanelsMenu
          className={barKey}
          names={names}
          ids={ids}
          open={panels.open}
          levelName={levelNamed(level).name}
          isChanged={panels.isChanged}
          onToggle={toggle}
          onReset={() => rearrange(panels.reset)}
        />
        {menu}
      </InBar>
      <div data-desk className="flex flex-col bg-panel text-sm font-medium leading-normal text-ink tabular-nums stage:h-[calc(100dvh-var(--bar))]">
        {isWide ? null : head}
        {notice}
        <div className={cn("flex min-h-0 flex-1 flex-col gap-[var(--desk-gap)] p-[var(--desk-gap)] leading-snug", TEXT_SIZE[level])} style={style}>
          {isWide ? <Workspace layout={panels.layout} arrangement={`${level}-${panels.arrangement}`} render={render} onResize={panels.resize} /> : panels.open.map(render)}
        </div>
        {foot}
      </div>
    </>
  );
}
