import { formatLapTime } from "@/lib/lap/format";
import type { TowerRow } from "@/lib/rig/cloud";

import type { BoardRow } from "./home";

/** A leaderboard as the dot board writes it. */
export const towerRows = (rows: BoardRow[]): TowerRow[] =>
  rows.map((r) => [String(r.rank), r.driver, formatLapTime(r.timeMs), r.isYou ?? false]);
