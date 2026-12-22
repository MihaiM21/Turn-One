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
] as const;

export type V2Part = (typeof V2_PARTS)[number];

/** Parts that are on for everybody. */
export const V2_ENABLED: readonly V2Part[] = [];

export function resolveV2(override: string | undefined, enabled: readonly V2Part[] = V2_ENABLED): ReadonlySet<V2Part> {
  const value = override?.trim();
  if (!value) return new Set(enabled);
  if (value === "all") return new Set(V2_PARTS);
  const names = value.split(",").map((n) => n.trim());
  return new Set([...enabled, ...V2_PARTS.filter((p) => names.includes(p))]);
}

const ON = resolveV2(process.env.NEXT_PUBLIC_UI_V2);

export const isV2 = (part: V2Part): boolean => ON.has(part);
