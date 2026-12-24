/** Backups of everything Turn One keeps, for admins. */

import { format } from "date-fns";

import { request, SimApiError, simApiBase } from "@/lib/simracing/api";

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

export type Origin = "made" | "uploaded" | "copied" | "before_restore";

export interface Backup {
  id: string;
  /** "checking": an uploaded file is being read. */
  state: "running" | "checking" | "ready" | "failed";
  origin: Origin;
  /** The file's name, or the database it was copied from. */
  originDetail: string | null;
  turnOneVersion: string | null;
  /** The moment its data is from. For an uploaded file that is when it was made, wherever that was. */
  dataFrom: string | null;
  restore: { isPossible: boolean; problem: string | null };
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

export const when = (at: string) => format(new Date(at), "d MMM, HH:mm");

/** `of 22 Dec, 16:15`, as in "the backup of". */
export const dataDate = ({ dataFrom }: Backup) => (dataFrom ? `of ${when(dataFrom)}` : "from an unknown date");

/** Where one that wasn't made with the button came from. */
export function originLine({ origin, originDetail, dataFrom, state }: Backup): string | null {
  if (origin === "uploaded") {
    const file = `Uploaded${originDetail ? `: ${originDetail}` : ""}`;
    // Until the file has been read, there is no date to give.
    if (state === "checking" && !dataFrom) return file;
    return `${file}, data from ${dataFrom ? when(dataFrom) : "an unknown date"}`;
  }
  if (origin === "copied") return originDetail ? `Copied from ${originDetail}` : "Copied from another database";
  return origin === "before_restore" ? "Made before a restore" : null;
}

// ------------------------------------------------------------------------------------------ copying a database

export interface CopyRequest {
  password: string;
  postgres: { host: string; port: number; database: string; username: string; password: string; ssl: "prefer" | "require" | "disable" };
  influx?: { url: string; token: string };
}

export const copyDatabase = (what: CopyRequest) => request<Backup>(`${ROOT}/copy`, json("POST", what));

// ------------------------------------------------------------------------------------------ restoring

export type RestoreStep = "saving" | "checking" | "preparing" | "accounts" | "raw" | "files" | "finishing";

export interface RestoreJob {
  id: string;
  backupId: string;
  state: "running" | "done" | "failed";
  step: RestoreStep | null;
  parts: { id: SourceId; state: "waiting" | "running" | "done" | "failed" | "undone" }[];
  /** Turn One is closed for everybody right now. */
  isClosed: boolean;
  /** For a failed one: something is different from before. */
  isChanged: boolean;
  problem: string | null;
  safetyBackupId: string | null;
  mustSignIn: boolean;
  startedAt: string;
  finishedAt: string | null;
}

export const startRestore = (id: string, what: { password: string; parts: SourceId[]; safetyBackup: boolean }) => request<RestoreJob>(`${ROOT}/${id}/restore`, json("POST", what));
/** Undefined when there was none. */
export const getLatestRestore = () => request<RestoreJob | undefined>(`${ROOT}/restores/latest`);

/** Asked without the sign-in: half way through, it may not work. */
export async function getRestore(id: string): Promise<RestoreJob> {
  const res = await fetch(`${simApiBase()}${ROOT}/restores/${id}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new SimApiError(res.status, `${res.status}`);
  return res.json();
}

export const STEP_WORDS: Record<RestoreStep, string> = {
  saving: "Making a backup of what is here",
  checking: "Checking the file",
  preparing: "Laying out the new data",
  accounts: "Replacing accounts and laps",
  raw: "Switching raw data",
  files: "Switching files",
  finishing: "Opening Turn One again",
};
const STEPS = Object.keys(STEP_WORDS) as RestoreStep[];

/** The steps this restore goes through, each done, being done or still to come. */
export function stepsOf(job: RestoreJob, hasSafety: boolean): { id: RestoreStep; words: string; state: "done" | "now" | "later" }[] {
  const has = (id: SourceId) => job.parts.some((p) => p.id === id);
  const applies: Record<RestoreStep, boolean> = {
    saving: hasSafety || !!job.safetyBackupId,
    checking: true,
    preparing: has("influx") || has("uploads"),
    accounts: has("postgres"),
    raw: has("influx"),
    files: has("uploads"),
    finishing: true,
  };
  const at = job.step ? STEPS.indexOf(job.step) : -1;
  return STEPS.filter((id, i) => applies[id] || i === at).map((id) => ({
    id,
    words: STEP_WORDS[id],
    state: job.state === "done" || STEPS.indexOf(id) < at ? "done" : id === job.step ? "now" : "later",
  }));
}

/** What the backup has to give back. */
export const partsOf = (backup: Backup) => SOURCE_IDS.filter((id) => backup.parts.find((p) => p.id === id)?.state === "done");

const LOST: Record<SourceId, string> = { postgres: "everything", influx: "what the sims sent", uploads: "what was uploaded" };

/** What choosing a part means, under its switch. */
export function partLine({ dataFrom }: Backup, id: SourceId, isOn: boolean): string {
  if (!isOn) return "Stays as it is.";
  return dataFrom ? `${capital(LOST[id])} since ${when(dataFrom)} is gone.` : "What is here now is gone.";
}
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

export function restoreLines(parts: ReadonlySet<SourceId>): string[] {
  return [
    "What is here now is replaced by what is in this backup.",
    "Turn One is closed for everybody while it runs.",
    ...(parts.has("postgres") ? ["Everybody signs in again, on Turn One Link too."] : []),
  ];
}

export function changedLine(job: RestoreJob): string {
  if (!job.isChanged) return "Nothing was changed.";
  const changed = job.parts.filter((p) => p.state === "done" || p.state === "failed").map((p) => SHORT_NAMES[p.id]);
  return changed.length ? `Some of it was changed: ${changed.join(", ")}.` : "Some of it was changed.";
}
