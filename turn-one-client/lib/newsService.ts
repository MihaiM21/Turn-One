import type { SessionDashboardData } from "@/types/news-types";
import { fetchFromExternalAPI } from "@/lib/data-fetcher";

const normalizeToRows = (raw: unknown): Record<string, unknown>[] => {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
  if (Array.isArray(obj.points)) return obj.points as Record<string, unknown>[];
  // Pandas columnar: { LapNumber: { "0": 1, "1": 2 }, LapTime: { "0": 83.4 }, ... }
  const keys = Object.keys(obj);
  if (keys.length === 0) return [];
  const firstVal = obj[keys[0]];
  if (firstVal && typeof firstVal === "object" && !Array.isArray(firstVal)) {
    const indices = Object.keys(firstVal as Record<string, unknown>);
    return indices.map((i) => {
      const row: Record<string, unknown> = {};
      keys.forEach((k) => { row[k] = (obj[k] as Record<string, unknown>)[i]; });
      return row;
    });
  }
  return [];
};

/** The latest session with published results, through the browser-facing proxy. */
export async function getLatestSessionDataClient(): Promise<SessionDashboardData> {
  const raw = (await fetchFromExternalAPI(`v2/dashboard`)) as SessionDashboardData;
  // The row fields aren't guaranteed to arrive as arrays — while a session is
  // still being published upstream they can be null, an object, or pandas
  // columnar. Charts call .map on them, so an unexpected shape used to crash
  // the whole page (and fail `next build` during prerender).
  const rows = <T,>(v: unknown) => normalizeToRows(v) as unknown as T[];
  const optionalRows = <T,>(v: unknown) => (v == null ? undefined : rows<T>(v));
  return {
    ...raw,
    top_speed: rows(raw?.top_speed),
    throttle_comparison: rows(raw?.throttle_comparison),
    qualifying_results: optionalRows(raw?.qualifying_results),
    race_results: optionalRows(raw?.race_results),
  };
}
