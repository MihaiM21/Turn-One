"use client";

import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { Panel, PanelNote } from "@/components/workbench/panel";

const PAGE_LABELS: Record<string, string> = {
  live: "Live timing",
  generator: "Plot generator",
  predictions: "Predictions",
  simracing: "Sim racing",
};

/** In place of a page an admin has switched off. */
export function MaintenanceScreen({ slug, message }: { slug: string; message?: string }) {
  return (
    <>
      <InBar>
        <PageHead isTitle />
      </InBar>
      <div data-desk className="flex flex-col bg-panel p-[var(--desk-gap)] text-sm font-medium text-ink stage:h-[calc(100dvh-var(--bar))]">
        <Panel title={PAGE_LABELS[slug] ?? slug} className="flex-1">
          <PanelNote>{message?.trim() || "This page is closed while we work on it. Try again later."}</PanelNote>
        </Panel>
      </div>
    </>
  );
}
