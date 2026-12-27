"use client";

import { useEffect, useState } from "react";

import { drivers_2025, drivers_2026 } from "@/lib/constants/drivers";
import { fetchFromExternalAPI } from "@/lib/data-fetcher";

import type { GridDriver } from "./driver-grid";

const GRIDS: Record<string, string[]> = { "2025": drivers_2025, "2026": drivers_2026 };
/** The season the API's list of drivers is about: in another one a driver may be in another team. */
const LISTED = "2026";

/** Who drove in a season, team mates next to each other, with their colours where we know them. */
export function useGrid(year: string): GridDriver[] {
  const [known, setKnown] = useState<Map<string, GridDriver>>(new Map());
  useEffect(() => {
    let isGone = false;
    fetchFromExternalAPI("static/drivers")
      .then((raw) => {
        const { drivers = [] } = raw as { drivers?: GridDriver[] };
        if (!isGone) setKnown(new Map(drivers.map((d) => [d.code, d])));
      })
      // Without them the grid only has no colours.
      .catch(() => {});
    return () => {
      isGone = true;
    };
  }, []);
  const codes = GRIDS[year] ?? drivers_2026;
  return codes.map((code) => (year === LISTED ? (known.get(code) ?? { code }) : { code }));
}
