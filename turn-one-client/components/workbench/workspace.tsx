"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";

import { isPanel, panelsOf, type Layout, type Split as SplitLayout } from "@/lib/workbench/layout";
import { cn } from "@/lib/utils";

interface WorkspaceProps<Id extends string> {
  layout: Layout<Id>;
  /** Changes when the panels do; sizes start again from the layout then. */
  arrangement: string;
  render: (id: Id) => ReactNode;
  onResize: (path: number[], shares: number[]) => void;
}

/** Panels with edges you can drag, or move with the arrow keys. */
export function Workspace<Id extends string>({ layout, arrangement, render, onResize }: WorkspaceProps<Id>) {
  return <Node key={arrangement} layout={layout} path={[]} render={render} onResize={onResize} />;
}

function Node<Id extends string>({ layout, path, render, onResize }: Omit<WorkspaceProps<Id>, "arrangement"> & { path: number[] }) {
  if (isPanel(layout)) return render(layout);
  return <Split layout={layout} path={path} render={render} onResize={onResize} />;
}

const SMALLEST = 12;

function Split<Id extends string>({
  layout,
  path,
  render,
  onResize,
}: Omit<WorkspaceProps<Id>, "arrangement" | "layout"> & { layout: SplitLayout<Id>; path: number[] }) {
  const { split, parts } = layout;
  const sizes = useRef<number[] | null>(null);
  // Kept when the edge is let go, not on every pixel. The keyboard has no such moment, so a pause counts too.
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keep = () => {
    clearTimeout(pause.current);
    if (sizes.current) onResize(path, sizes.current.map((s) => s / 100));
    sizes.current = null;
  };
  useEffect(() => () => clearTimeout(pause.current), []);

  const total = parts.reduce((sum, part) => sum + part.share, 0);
  return (
    <PanelGroup
      direction={split === "row" ? "horizontal" : "vertical"}
      onLayout={(next) => {
        // It also reports the sizes it starts with.
        if (next.every((size, i) => Math.abs(size - (parts[i].share / total) * 100) < 0.05)) return;
        sizes.current = next;
        clearTimeout(pause.current);
        pause.current = setTimeout(keep, 400);
      }}
    >
      {parts.map((part, i) => (
        <Fragment key={panelsOf(part.layout).join()}>
          {i ? (
            <PanelResizeHandle
              aria-label={split === "row" ? "Resize, left and right" : "Resize, up and down"}
              hitAreaMargins={{ coarse: 12, fine: 3 }}
              className={cn(
                "flex-none bg-panel outline-none transition-colors hover:bg-panel-strong focus-visible:bg-ink data-[resize-handle-state=drag]:bg-ink-dim",
                split === "row" ? "w-[var(--desk-gap)]" : "h-[var(--desk-gap)]",
              )}
            />
          ) : null}
          <Panel defaultSize={(part.share / total) * 100} minSize={SMALLEST} className="flex min-h-0 min-w-0 flex-col">
            <Node layout={part.layout} path={[...path, i]} render={render} onResize={onResize} />
          </Panel>
        </Fragment>
      ))}
    </PanelGroup>
  );
}
