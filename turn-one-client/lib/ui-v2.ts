/**
 * Which parts of the site show the v2 interface. Everything for 2.0 is merged into `dev` with its
 * part switched off, so `dev` stays shippable; switching a part on is a one-line change here.
 *
 * `NEXT_PUBLIC_UI_V2` overrides the list while developing: `all`, or a comma-separated list such as
 * `site,home`. It is read at build time, so public pages stay static.
 */
export const V2_PARTS = [
  /** Header and footer shared by every public page. */
  "site",
  "home",
  "product",
  "link",
  "pricing",
  "archive",
  "company",
  /** Every scene of the 3D instrument on one page, for checking it on different screens. */
  "lab",
  /** Sign in, join, password pages. */
  "auth",
  /** Sidebar, top bar, levels and panels around every app page. */
  "shell",
  "lap",
  "app-home",
  "laps",
  "live",
  "leaderboards",
  "settings",
  /** Where Turn One Link is signed in, and what it listens to. */
  "computers",
  /** Your page, and everybody else's. */
  "driver",
  /** The page with the links, and what OBS shows. */
  "overlays",
  "rewards",
] as const;

export type V2Part = (typeof V2_PARTS)[number];

/** Parts that are on for everybody. */
export const V2_ENABLED: readonly V2Part[] = [];

/** Public pages: their header, footer and 3D drawing belong to `site`, so none of them works without it. */
const ON_THE_SITE: readonly V2Part[] = ["home", "product", "link", "pricing", "archive", "company", "lab", "auth"];

/** App pages: their controls sit in the new frame, so none of them works without it. */
const IN_THE_APP: readonly V2Part[] = ["lap", "app-home", "laps", "live", "leaderboards", "settings", "computers", "driver", "overlays", "rewards"];

export function resolveV2(override: string | undefined, enabled: readonly V2Part[] = V2_ENABLED): ReadonlySet<V2Part> {
  const value = override?.trim();
  if (value === "all") return new Set(V2_PARTS);
  const names = value?.split(",").map((n) => n.trim()) ?? [];
  const on = new Set([...enabled, ...V2_PARTS.filter((p) => names.includes(p))]);
  if (ON_THE_SITE.some((p) => on.has(p))) on.add("site");
  if (IN_THE_APP.some((p) => on.has(p))) on.add("shell");
  // Whether your laps train the coach is asked in Settings now, and no longer on the page of the computers.
  if (on.has("computers")) on.add("settings");
  return on;
}

const ON = resolveV2(process.env.NEXT_PUBLIC_UI_V2);

export const isV2 = (part: V2Part): boolean => ON.has(part);
