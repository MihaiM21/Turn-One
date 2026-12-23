/** Every lap of every driver, for admins: what the server sends, what it is asked, and how it is put in words. */

import { formatLapTime, formatMetres, groupThousands } from "@/lib/lap/format";
import { request, SimApiError } from "@/lib/simracing/api";
import { SIMS } from "@/lib/simracing/sims";
import { withUnit, type Unit } from "@/lib/units";

export const LAP_PROBLEMS = ["failed", "stuck", "no_telemetry", "old_version", "bad_time", "sectors", "distance", "speed", "no_corners", "board", "session_best"] as const;
export type LapProblem = (typeof LAP_PROBLEMS)[number];

export const PROBLEMS: Record<LapProblem, { short: string; sentence: string }> = {
  failed: { short: "Failed", sentence: "Processing ended with an error." },
  stuck: { short: "Stuck", sentence: "It has been waiting to be processed for more than 10 minutes." },
  no_telemetry: { short: "No telemetry", sentence: "There is no processed telemetry, although there should be." },
  old_version: { short: "Older processing", sentence: "It was processed by an older version." },
  bad_time: { short: "Impossible time", sentence: "It counts as valid, but its time can’t be right." },
  sectors: { short: "Sectors don’t add up", sentence: "The three sectors don’t add up to the lap time." },
  distance: { short: "Wrong distance", sentence: "The distance driven doesn’t match the length of the track." },
  speed: { short: "Impossible speed", sentence: "The top speed is higher than a car in these sims can reach." },
  no_corners: { short: "No corners", sentence: "It is a full, valid lap, but no corner was found in it." },
  board: { short: "Leaderboard out of date", sentence: "What the leaderboards have about this lap is out of date." },
  session_best: { short: "Wrong session best", sentence: "The best lap of its session is wrong." },
};

export const LAP_KINDS = ["Flying", "OutLap", "InLap", "Pit", "Partial", "Aborted"] as const;
export type LapKind = (typeof LAP_KINDS)[number];
export const KIND_WORDS: Record<LapKind, string> = { Flying: "Flying lap", OutLap: "Out lap", InLap: "In lap", Pit: "Pit lap", Partial: "Part of a lap", Aborted: "Abandoned" };

export type LapStatus = "legacy" | "pending" | "processed" | "skipped" | "failed";

/** Why a lap doesn't count, for every reason the server's leaderboard check gives. */
export const BOARD_REASONS: Record<string, string> = {
  not_processed: "it isn’t processed",
  sim_invalid: "the lap isn’t valid",
  not_flying_lap: "it isn’t a flying lap",
  no_lap_time: "it has no lap time",
  sector_sum_mismatch: "the sectors don’t add up",
  distance_short: "the distance is too short for the track",
  distance_long: "the distance is too long for the track",
  speed_implausible: "the top speed can’t be right",
  time_implausible: "the time is too quick to be a real lap",
  unknown_track: "the track isn’t in the catalog",
  unknown_car: "the car isn’t in the catalog",
  excluded_by_admin: "an admin took it off",
};
export const boardReason = (key: string) => BOARD_REASONS[key] ?? "it failed another check";

export interface AdminLap {
  id: string;
  sessionId: string;
  driver: { id: string; username: string };
  sim: "acc" | "ac" | "iracing" | "f1_25" | "f1_26";
  track: string;
  car: string;
  lapNumber: number;
  lapTimeMs: number | null;
  sectorsMs: (number | null)[];
  isValid: boolean;
  kind: LapKind;
  status: LapStatus;
  error: string | null;
  recordedAt: string;
  distanceM: number | null;
  trackLengthM: number | null;
  maxSpeedKmh: number;
  corners: number;
  hasTelemetry: boolean;
  processorVersion: number | null;
  sessionBestMs: number | null;
  board: { isEligible: boolean; reasons: string[] } | null;
  isExcluded: boolean;
  problems: LapProblem[];
  edit: { at: string; by: string | null } | null;
}

export interface LapSummary {
  totalLaps: number;
  lapsWithProblems: number;
  problems: { key: LapProblem; count: number }[];
  lostUploads: number;
  rawData: { isReachable: boolean; problem: string | null };
}

export interface LapPage {
  items: AdminLap[];
  total: number;
  page: number;
  pageSize: number;
}

export interface RawData {
  state: "found" | "none" | "unreachable";
  ticks: number;
}

export interface LapChange {
  lapTimeMs: number | null;
  sectorsMs: (number | null)[];
  isValid: boolean;
  kind: LapKind;
}

export interface RepairResult {
  lapId: string;
  driver: string;
  track: string;
  lapNumber: number;
  outcome: "fixed" | "improved" | "unchanged" | "failed";
  note: string | null;
  problemsLeft: LapProblem[];
}

export interface RepairJob {
  id: string;
  state: "queued" | "running" | "done" | "failed";
  total: number;
  done: number;
  fixed: number;
  improved: number;
  unchanged: number;
  failed: number;
  results: RepairResult[];
  startedAt: string;
  finishedAt: string | null;
  problem: string | null;
}

export interface LostUpload {
  id: string;
  driver: { id: string; username: string } | null;
  sessionId: string;
  lapNumber: number;
  status: string;
  error: string | null;
  sizeBytes: number;
  tickCount: number;
  receivedAt: string;
}

// ------------------------------------------------------------------------------------------ the address

export const PAGE_SIZE = 50;
export const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "fastest", label: "Quickest" },
] as const;
export type LapSort = (typeof SORTS)[number]["value"];

export interface LapFilters {
  problem: LapProblem | "any" | null;
  sim: AdminLap["sim"] | null;
  search: string;
  sort: LapSort;
  page: number;
}

export const NO_FILTERS: LapFilters = { problem: null, sim: null, search: "", sort: "newest", page: 1 };

/** What the address asks for. Anything it can't mean is as if it wasn't there. */
export function readFilters(search: { get: (key: string) => string | null }): LapFilters {
  const problem = search.get("problem");
  const sim = search.get("sim");
  const sort = search.get("sort");
  const page = Number(search.get("page"));
  return {
    problem: problem === "any" || LAP_PROBLEMS.some((p) => p === problem) ? (problem as LapFilters["problem"]) : null,
    sim: SIMS.find((s) => s.id === sim)?.id ?? null,
    search: search.get("search") ?? "",
    sort: SORTS.find((s) => s.value === sort)?.value ?? "newest",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The filters as a query, without what is at its usual value. The page's address and the server read the same names. */
export function filterQuery(filters: LapFilters, lap?: string | null): string {
  const query = new URLSearchParams();
  if (filters.problem) query.set("problem", filters.problem);
  if (filters.sim) query.set("sim", filters.sim);
  if (filters.search.trim()) query.set("search", filters.search.trim());
  if (filters.sort !== "newest") query.set("sort", filters.sort);
  if (filters.page > 1) query.set("page", String(filters.page));
  if (lap) query.set("lap", lap);
  return query.toString();
}

// ------------------------------------------------------------------------------------------ the server

const ROOT = "/api/admin/laps";
const send = <T>(path: string, method: string, body?: unknown) =>
  request<T>(path, { method, ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });

export const getSummary = () => request<LapSummary>(`${ROOT}/summary`);
export const getLaps = (filters: LapFilters) => {
  const query = filterQuery(filters);
  return request<LapPage>(query ? `${ROOT}?${query}` : ROOT);
};
export const getLap = (id: string) => request<AdminLap>(`${ROOT}/${id}`);
export const getRawData = (id: string) => request<RawData>(`${ROOT}/${id}/raw`);
export const changeLap = (id: string, change: LapChange) => send<AdminLap>(`${ROOT}/${id}`, "PUT", change);
export const undoChange = (id: string) => send<AdminLap>(`${ROOT}/${id}/edit`, "DELETE");
export const setExcluded = (id: string, isExcluded: boolean) => send<AdminLap>(`${ROOT}/${id}/excluded`, "PUT", { isExcluded });
export const deleteLap = (id: string) => send<void>(`${ROOT}/${id}`, "DELETE");
export const startRepair = (what: { lapIds: string[]; rebuild?: boolean } | { problem: LapProblem | "any" }) => send<RepairJob>(`${ROOT}/repair`, "POST", what);
/** Undefined when there was none since the server started. */
export const getNewestRepair = () => request<RepairJob | undefined>(`${ROOT}/repair`);
export const getRepair = (id: string) => request<RepairJob>(`${ROOT}/repair/${id}`);
export const getLostUploads = () => request<{ items: LostUpload[]; total: number }>(`${ROOT}/uploads`);

/** The server's own sentence when it has one. */
export function problemText(error: unknown, otherwise = "That didn’t work. Try again."): string {
  if (!(error instanceof SimApiError)) return "We couldn’t reach our server. Try again in a minute.";
  // Without a sentence of its own the message is only the status line.
  return /^\d{3}( |$)/.test(error.message) ? otherwise : error.message;
}

// ------------------------------------------------------------------------------------------ lap times

/** `2:05.612`, or `34.720` under a minute. */
export const formatTime = (ms: number): string => (ms >= 60_000 ? formatLapTime(ms) : (ms / 1000).toFixed(3));

/** Reads `2:05.612`, `2:05.6` or `65.4`. Null for nothing typed, undefined for what isn't a time. */
export function parseTime(text: string): number | null | undefined {
  const typed = text.trim();
  if (!typed) return null;
  const found = /^(?:(\d{1,2}):([0-5]\d)|(\d{1,4}))(?:\.(\d{1,3}))?$/.exec(typed);
  if (!found) return undefined;
  const [, minutes, seconds, alone, fraction = ""] = found;
  return (Number(minutes ?? 0) * 60 + Number(seconds ?? alone)) * 1000 + Number(fraction.padEnd(3, "0"));
}

const MOST_MS = 3_600_000;

/** The shortest lap the server believes: 20 s, or the track at 360 km/h when that is longer. */
export const shortestLapMs = (trackLengthM: number | null) => Math.max(20_000, Math.trunc((trackLengthM ?? 0) * 10));

export interface LapForm {
  time: string;
  sectors: [string, string, string];
  kind: LapKind;
  isValid: boolean;
}

export const formOf = (lap: AdminLap): LapForm => {
  const written = (ms: number | null | undefined) => (ms == null ? "" : formatTime(ms));
  return { time: written(lap.lapTimeMs), sectors: [written(lap.sectorsMs[0]), written(lap.sectorsMs[1]), written(lap.sectorsMs[2])], kind: lap.kind, isValid: lap.isValid };
};

export interface FormProblems {
  time?: string;
  sectors: (string | undefined)[];
  kind?: string;
}

/** What the server would refuse, beside its field. `change` is what to send when there is nothing. */
export function checkForm(form: LapForm, trackLengthM: number | null): { problems: FormProblems; change: LapChange | null } {
  const read = (text: string): { ms: number | null; problem?: string } => {
    const ms = parseTime(text);
    if (ms === undefined) return { ms: null, problem: "Type it like 2:05.612 or 34.720." };
    if (ms !== null && (ms < 1 || ms > MOST_MS)) return { ms: null, problem: "It has to be above zero and at most an hour." };
    return { ms };
  };
  const time = read(form.time);
  const sectors = form.sectors.map(read);
  const problems: FormProblems = { time: time.problem, sectors: sectors.map((s) => s.problem) };
  if (form.isValid) {
    if (form.kind !== "Flying") problems.kind = "Only a flying lap can be valid.";
    const shortest = shortestLapMs(trackLengthM);
    if (!time.problem && (time.ms === null || time.ms < shortest)) problems.time = `A valid lap here takes at least ${formatTime(shortest)}.`;
  }
  const isClean = !problems.time && !problems.kind && problems.sectors.every((p) => !p);
  return { problems, change: isClean ? { lapTimeMs: time.ms, sectorsMs: sectors.map((s) => s.ms), isValid: form.isValid, kind: form.kind } : null };
}

// ------------------------------------------------------------------------------------------ words

/** `4 212 laps`, `1 lap` */
export const count = (n: number, one: string, many = `${one}s`) => `${groupThousands(n)} ${n === 1 ? one : many}`;

export function summaryLine({ totalLaps, lapsWithProblems }: LapSummary): string {
  if (!totalLaps) return "No laps yet.";
  if (!lapsWithProblems) return `No problems in ${count(totalLaps, "lap")}.`;
  return `${count(totalLaps, "lap")}, ${groupThousands(lapsWithProblems)} with a problem.`;
}

const sum = (values: (number | null)[]) => (values.length === 3 && values.every((v) => v !== null) ? values.reduce<number>((a, v) => a + (v ?? 0), 0) : null);
export const sectorSum = sum;

/** The figures that show a problem. Null when the sentence says it all. */
export function problemFigures(problem: LapProblem, lap: AdminLap, speed: Unit): string | null {
  const time = lap.lapTimeMs === null ? "no time" : formatTime(lap.lapTimeMs);
  switch (problem) {
    case "failed":
      return lap.error ?? "No error text was kept.";
    case "stuck":
      return null;
    case "no_telemetry":
      return lap.status === "legacy" ? "It was recorded before laps were processed." : "It says processed, but nothing was kept.";
    case "old_version":
      return lap.processorVersion === null ? null : `Processed by version ${lap.processorVersion}.`;
    case "bad_time":
      return lap.trackLengthM ? `${time} on a track of ${formatMetres(lap.trackLengthM)}.` : `The lap says ${time}.`;
    case "sectors": {
      const made = sum(lap.sectorsMs);
      return made === null ? null : `The sectors make ${formatTime(made)}, the lap says ${time}.`;
    }
    case "distance":
      return lap.distanceM === null || lap.trackLengthM === null ? null : `${formatMetres(lap.distanceM)} of ${formatMetres(lap.trackLengthM)}.`;
    case "speed":
      return `Top speed ${withUnit(speed, lap.maxSpeedKmh)}.`;
    case "no_corners":
      return null;
    case "board":
      if (!lap.board) return "It was never checked.";
      return lap.board.isEligible && !lap.isValid ? "It counts, although the lap isn’t valid." : "It was checked before the lap or the rules changed.";
    case "session_best": {
      const best = lap.sessionBestMs === null ? null : formatTime(lap.sessionBestMs);
      if (!lap.isValid) return `This lap isn’t valid, yet its ${time} is the session’s best.`;
      return best ? `This lap’s ${time} is quicker than the session’s best of ${best}.` : `This lap’s ${time} is valid, but the session has no best.`;
    }
  }
}

export function boardLine(lap: AdminLap): string {
  if (lap.isExcluded) return "Taken off by an admin";
  if (!lap.board) return "Never checked";
  if (lap.board.isEligible) return "Counts for the leaderboards";
  return lap.board.reasons.length ? `Doesn’t count: ${lap.board.reasons.map(boardReason).join(", ")}` : "Doesn’t count";
}

export function rawLine(raw: RawData | null | undefined): string {
  if (raw === null) return "Looking…";
  if (!raw || raw.state === "unreachable") return "Can’t be reached";
  return raw.state === "none" ? "None left" : `Still here, ${count(raw.ticks, "reading")}`;
}

/** `Repaired 12 laps: 9 fixed, 2 can’t be, 1 failed.` */
export function repairLine(job: RepairJob): string {
  if (job.state === "queued" || job.state === "running") {
    return `Repairing ${groupThousands(job.done)} of ${groupThousands(job.total)}: ${groupThousands(job.fixed)} fixed, ${groupThousands(job.improved + job.unchanged + job.failed)} left as they were`;
  }
  const parts = [
    job.fixed && `${groupThousands(job.fixed)} fixed`,
    job.improved && `${groupThousands(job.improved)} better but not fixed`,
    job.unchanged && `${groupThousands(job.unchanged)} can’t be`,
    job.failed && `${groupThousands(job.failed)} failed`,
  ].filter(Boolean);
  const line = `Repaired ${count(job.done, "lap")}${parts.length ? `: ${parts.join(", ")}` : ""}.`;
  return job.state === "failed" ? `The repair stopped. ${job.problem ?? ""} ${line}`.replace(/\s+/g, " ") : line;
}

export const OUTCOME_WORDS: Record<RepairResult["outcome"], string> = { fixed: "Fixed", improved: "Better, not fixed", unchanged: "Left as it was", failed: "Failed" };

export const isRunning = (job: RepairJob | null) => job?.state === "queued" || job?.state === "running";
