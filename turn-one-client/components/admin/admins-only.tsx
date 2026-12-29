"use client";

import { useEffect, useState, type ReactNode } from "react";

import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useIsAdmin } from "@/hooks/use-is-admin";

/** Nothing inside is drawn, so nothing is asked of the server, unless an admin is looking. */
export function AdminsOnly({ title, children }: { title: string; children: ReactNode }) {
  const isAdmin = useIsAdmin();
  // Who is looking is only known once the page is in the browser.
  const [isKnown, setKnown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setKnown(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (isAdmin) return children;
  if (!isKnown) return null;
  return (
    <>
      <InBar>
        <PageHead isTitle />
      </InBar>
      <div data-desk className="flex flex-col bg-panel p-[var(--desk-gap)] text-sm font-medium text-ink stage:h-[calc(100dvh-var(--bar))]">
        <Panel title={title} className="flex-1">
          <PanelNote>This page is for admins.</PanelNote>
        </Panel>
      </div>
    </>
  );
}
