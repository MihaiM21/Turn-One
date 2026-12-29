/** Tracks and cars seen for the first time: approving them as they are, or joining them to a curated one. */

import { count } from "@/lib/admin/laps";
import { BOARD_SIMS, type BoardSim, type CatalogCar, type CatalogTrack, type MergeResult } from "@/lib/simracing/leaderboards";

export type SimFilter = BoardSim | "all";
/** iRacing is where new tracks and cars mostly come from, so the page starts there. */
export const readSim = (value: string | null): SimFilter => (value === "all" ? "all" : (BOARD_SIMS.find((s) => s.value === value)?.value ?? "iracing"));

export const simName = (sim: string) => BOARD_SIMS.find((s) => s.value === sim)?.label ?? sim;

export const kilometres = (metres: number) => `${(metres / 1000).toFixed(3)} km`;

export interface Target {
  slug: string;
  name: string;
  detail: string | null;
}

export const trackTargets = (tracks: CatalogTrack[]): Target[] =>
  byName(tracks.filter((t) => t.curated).map((t) => ({ slug: t.slug, name: t.name, detail: [t.country, t.lengthM ? kilometres(t.lengthM) : null].filter(Boolean).join(", ") || null })));

export const carTargets = (cars: CatalogCar[]): Target[] =>
  byName(cars.filter((c) => c.curated).map((c) => ({ slug: c.slug, name: c.name, detail: c.class?.toUpperCase() ?? null })));

const byName = (targets: Target[]) => targets.sort((a, b) => a.name.localeCompare(b.name));

export const findTargets = (targets: Target[], typed: string): Target[] => {
  const wanted = typed.trim().toLowerCase();
  return wanted ? targets.filter((t) => `${t.name} ${t.slug}`.toLowerCase().includes(wanted)) : targets;
};

export interface ApproveForm {
  name: string;
  slug: string;
  country: string;
  lengthM: string;
  carClass: string;
}

/** A field left empty keeps what is there. */
export function trackApproval(form: ApproveForm) {
  const length = Number(form.lengthM);
  return {
    slug: form.slug.trim() || undefined,
    name: form.name.trim() || undefined,
    country: form.country.trim() || undefined,
    lengthM: Number.isFinite(length) && length > 0 ? length : undefined,
  };
}

export const carApproval = (form: ApproveForm) => ({ slug: form.slug.trim() || undefined, name: form.name.trim() || undefined, class: form.carClass || undefined });

export const mergedLine = (from: string, into: string, { aliasesMoved, lapsMoved }: MergeResult) =>
  `Merged ${from} into ${into}: ${count(aliasesMoved, "alias", "aliases")} and ${count(lapsMoved, "lap")} moved.`;
