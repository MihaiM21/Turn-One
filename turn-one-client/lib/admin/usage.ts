/** Plot requests and the tokens they cost, as admins read them. */

import { format } from "date-fns";

import type { TelemetryLogSettings, TelemetryRequest, TelemetryRequestPage, TelemetryUsagePoint, TelemetryUsageSummary } from "@/lib/adminService";
import { request } from "@/lib/simracing/api";

import { sendJson } from "./words";

export const RANGES = [
  { value: "7d", label: "Last 7 days", days: 7, bucket: "day" },
  { value: "30d", label: "Last 30 days", days: 30, bucket: "day" },
  { value: "90d", label: "Last 90 days", days: 90, bucket: "week" },
  { value: "365d", label: "Last 12 months", days: 365, bucket: "month" },
] as const;
export type Range = (typeof RANGES)[number];

export const readRange = (value: string | null): Range => RANGES.find((r) => r.value === value) ?? RANGES[1];

export function rangeBounds(range: Range, now = new Date()) {
  const from = new Date(now);
  from.setDate(from.getDate() - range.days);
  return { from: from.toISOString(), to: now.toISOString() };
}

export const PAGE_SIZE = 25;

/** `4 Mar`, or `Mar 26` when a point is a month. */
export const bucketLabel = (at: string, bucket: Range["bucket"]) => format(new Date(at), bucket === "month" ? "MMM yy" : "d MMM");

export const sessionName = (r: Pick<TelemetryRequest, "year" | "eventName" | "session">) => `${r.year} ${r.eventName}, ${r.session}`;

export interface Scope {
  range: Range;
  userId: string | null;
}

function query(params: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== null && value !== undefined && value !== "") q.set(key, String(value));
  const text = q.toString();
  return text ? `?${text}` : "";
}

const ROOT = "/api/admin/telemetry-usage";

export const getSeries = ({ range, userId }: Scope) => request<TelemetryUsagePoint[]>(`${ROOT}/series${query({ ...rangeBounds(range), bucket: range.bucket, userId })}`);
export const getUsageSummary = ({ range, userId }: Scope) => request<TelemetryUsageSummary>(`${ROOT}/summary${query({ ...rangeBounds(range), userId })}`);
export const getRequests = ({ range, userId }: Scope, page: number, search: string) =>
  request<TelemetryRequestPage>(`${ROOT}/requests${query({ ...rangeBounds(range), userId, page, pageSize: PAGE_SIZE, search })}`);
export const deleteRequest = (id: string) => request<unknown>(`${ROOT}/requests/${id}`, { method: "DELETE" });
export const getRetention = () => request<TelemetryLogSettings>(`${ROOT}/settings`);
export const putRetention = (retentionDays: number, autoDeleteEnabled: boolean) => request<TelemetryLogSettings>(`${ROOT}/settings`, sendJson("PUT", { retentionDays, autoDeleteEnabled }));
