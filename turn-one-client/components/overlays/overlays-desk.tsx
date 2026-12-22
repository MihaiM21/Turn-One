"use client";

import { Desk } from "@/components/workbench/desk";
import { usePlan } from "@/hooks/use-plan";
import { OVERLAYS_LAYOUTS, OVERLAYS_PANELS, type OverlaysPanelId } from "@/lib/workbench/levels";

import { LinksPanel } from "./links-panel";
import { SourcesPanel } from "./sources-panel";
import { useOverlayLinks } from "./use-overlay-links";

const IDS = Object.keys(OVERLAYS_PANELS) as OverlaysPanelId[];

/** Your car's figures over a stream. */
export function OverlaysDesk() {
  const links = useOverlayLinks();
  const isIncluded = usePlan().features.overlayTokens;
  const panel = (id: OverlaysPanelId) => ({ node: id === "sources" ? <SourcesPanel links={links} isIncluded={isIncluded} /> : <LinksPanel links={links} isIncluded={isIncluded} /> });
  return <Desk page="overlays" ids={IDS} names={OVERLAYS_PANELS} layouts={OVERLAYS_LAYOUTS} panel={panel} />;
}
