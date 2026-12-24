import type { BoardPeriod, BoardSim } from "@/lib/simracing/leaderboards";
import { DEFAULT_UNITS, UNITS, type UnitChoice } from "@/lib/units";

export type OverlayId = "cockpit" | "lap" | "leaderboard";

/** What can be put over a stream, and the size OBS has to give it. */
export const OVERLAYS: { id: OverlayId; name: string; text: string; width: number; height: number }[] = [
  { id: "cockpit", name: "Cockpit", text: "Speed, gear, pedals and the gap to your best lap", width: 420, height: 72 },
  { id: "lap", name: "Lap timer", text: "This lap, the gap, your last lap and your best one", width: 320, height: 96 },
  { id: "leaderboard", name: "Leaderboard", text: "Where you are among the lap times on a track", width: 360, height: 240 },
];

export interface OverlayBoard {
  sim: BoardSim;
  track: string;
  /** "class:gt3" or the slug of a car. */
  car: string;
  period: BoardPeriod;
}

/** OBS keeps none of a driver's settings, so what an overlay has to know is in its address. */
export function overlayPath(token: string, id: OverlayId, { speed, board }: { speed: UnitChoice["speed"]; board: OverlayBoard | null }): string {
  const query = new URLSearchParams();
  if (id === "cockpit" && speed !== DEFAULT_UNITS.speed) query.set("speed", speed);
  if (id === "leaderboard" && board) for (const [name, value] of Object.entries(board)) query.set(name, value);
  return `/overlay/${encodeURIComponent(token)}/${id}${query.size ? `?${query}` : ""}`;
}

export const speedFrom = (query: URLSearchParams): UnitChoice["speed"] => {
  const speed = query.get("speed") ?? "";
  return Object.hasOwn(UNITS.speed, speed) ? (speed as UnitChoice["speed"]) : DEFAULT_UNITS.speed;
};

const SIMS: readonly string[] = ["acc", "f1_25", "f1_26", "iracing", "ac"];
const PERIODS: readonly string[] = ["all", "month", "week"];

/** Null for a link from before the board was in it: that one shows who has driven the most. */
export function boardFrom(query: URLSearchParams): OverlayBoard | null {
  const [sim, track, car, period] = ["sim", "track", "car", "period"].map((name) => query.get(name) ?? "");
  if (!SIMS.includes(sim) || !track || !car) return null;
  return { sim: sim as BoardSim, track, car, period: PERIODS.includes(period) ? (period as BoardPeriod) : "all" };
}

export interface BoardRow {
  rank: number;
  name: string;
  value: string;
  isOwner: boolean;
}

/** The rows there is room for: the top ones, or the ones around the owner when they are further down. */
export function rowsAround(rows: BoardRow[], room: number): BoardRow[] {
  const at = rows.findIndex((r) => r.isOwner);
  const start = Math.max(0, Math.min(rows.length - room, at - Math.floor(room / 2)));
  return rows.slice(at < room ? 0 : start, (at < room ? 0 : start) + room);
}
