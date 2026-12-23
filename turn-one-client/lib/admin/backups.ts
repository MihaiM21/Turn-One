/** Backups of everything Turn One keeps, for admins. */

import { request, simApiBase } from "@/lib/simracing/api";

export const SOURCE_IDS = ["postgres", "influx", "uploads"] as const;
export type SourceId = (typeof SOURCE_IDS)[number];

export const SOURCE_NAMES: Record<SourceId, string> = { postgres: "Accounts and laps", influx: "Raw data from the sims", uploads: "Uploaded files" };
/** The same, in the middle of a sentence. */
const SHORT_NAMES: Record<SourceId, string> = { postgres: "accounts and laps", influx: "raw data", uploads: "uploaded files" };

export interface BackupSource {
  id: SourceId;
  isAvailable: boolean;
  problem: string | null;
  sizeBytes: number | null;
  detail: string | null;
}

export type PartState = "waiting" | "running" | "done" | "failed" | "skipped";
export const PART_WORDS: Record<PartState, string> = { waiting: "Waiting", running: "Being copied…", done: "Done", failed: "Failed", skipped: "Left out" };

export interface BackupPart {
  id: SourceId;
  state: PartState;
  sizeBytes: number | null;
  problem: string | null;
}

export interface Backup {
  id: string;
  state: "running" | "ready" | "failed";
  isComplete: boolean;
  createdAt: string;
  finishedAt: string | null;
  createdBy: string;
  sizeBytes: number;
  sha256: string | null;
  problem: string | null;
  parts: BackupPart[];
}

export interface BackupOverview {
  sources: BackupSource[];
  backups: Backup[];
  keep: number;
  freeBytes: number | null;
}

const ROOT = "/api/admin/backups";
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const getBackups = () => request<BackupOverview>(ROOT);
export const makeBackup = (leftOut: ReadonlySet<SourceId>) => request<Backup>(ROOT, json("POST", leftOut.size ? { parts: SOURCE_IDS.filter((id) => !leftOut.has(id)) } : {}));
export const deleteBackup = (id: string) => request<void>(`${ROOT}/${id}`, { method: "DELETE" });
/** The address to fetch the file from, good once and for a minute. */
export const askForDownload = async (id: string, password: string, signal?: AbortSignal) =>
  simApiBase() + (await request<{ url: string }>(`${ROOT}/${id}/download`, { ...json("POST", { password }), signal })).url;

/** `812 B`, `1.4 MB`, `41 GB` */
export function formatBytes(bytes: number): string {
  const names = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let step = 0;
  while (value >= 1000 && step < names.length - 1) {
    value /= 1024;
    step++;
  }
  return `${step && value < 10 ? value.toFixed(1) : Math.round(value)} ${names[step]}`;
}

export interface Contents {
  text: string;
  /** Something asked for isn't inside. */
  isProblem: boolean;
  reason: string | null;
}

/** What a ready backup holds. Left out on purpose is only said; missing is a problem, with why. */
export function contentsOf(backup: Backup): Contents {
  const missing = SOURCE_IDS.filter((id) => backup.parts.find((p) => p.id === id)?.state !== "done");
  if (!missing.length) return { text: "Everything", isProblem: false, reason: null };
  const failed = backup.parts.filter((p) => p.state === "failed");
  const reason = failed.map((p) => p.problem).filter(Boolean).join(" ") || backup.problem;
  return { text: `Without ${missing.map((id) => SHORT_NAMES[id]).join(" and ")}`, isProblem: !backup.isComplete || failed.length > 0, reason: reason || null };
}

export const leftOutLine = (leftOut: ReadonlySet<SourceId>) =>
  leftOut.size ? `The next one is made without ${SOURCE_IDS.filter((id) => leftOut.has(id)).map((id) => SHORT_NAMES[id]).join(" and ")}.` : null;
