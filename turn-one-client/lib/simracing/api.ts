/**
 * Single API surface for the simracing section.
 *
 * Replaces the identical local `apiBase()` / `authHeaders()` pairs that were duplicated across
 * eight pages, and surfaces the HTTP status via `SimApiError` so callers can tell a plan gate
 * (403) apart from a genuine failure instead of showing a blank panel or an alert().
 */

import { notifyUnauthorized } from "@/lib/auth-utils";
import { noticeAnswer } from "@/lib/maintenance";
import type {
    CornerCompareDto,
    LapCornerDto,
    LapKind,
    LapOverlayDto,
    LapTelemetryDto,
    MultiChannelChartData,
    MyTrackDto,
    ReprocessStatusDto,
    SimSource,
    TrackLapListItemDto,
    TrackProfileDto,
} from "@/lib/simracing/protocol";

export class SimApiError extends Error {
    constructor(
        public readonly status: number,
        message: string
    ) {
        super(message);
        this.name = "SimApiError";
    }

    /** The backend returns 403 for features above the user's plan. */
    get isPlanGated() {
        return this.status === 403;
    }

    get isUnauthorized() {
        return this.status === 401;
    }
}

/** Backend origin without the trailing `/api`, since routes below include it explicitly. */
export function simApiBase() {
    const raw =
        process.env.NEXT_PUBLIC_BACKEND_URL ||
        (process.env.NODE_ENV === "development" ? "http://localhost:5271/api" : "https://backend.t1f1.com/api");
    return raw.replace(/\/api\/?$/, "");
}

function authHeaders(): Record<string, string> {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${simApiBase()}${path}`, {
        ...init,
        headers: { ...authHeaders(), ...(init.headers ?? {}) },
    });

    if (!res.ok) {
        // A 401 means the JWT expired or was revoked. There is no refresh flow,
        // so hand off to the auth layer to clear the session and redirect
        // instead of letting every subsequent request fail silently.
        if (res.status === 401) notifyUnauthorized();

        let message = `${res.status} ${res.statusText}`;
        try {
            const body = await res.json();
            noticeAnswer(res.status, body);
            if (body?.message) message = body.message;
            else if (typeof body === "string") message = body;
        } catch {
            /* non-JSON error body — keep the status line */
        }
        throw new SimApiError(res.status, message);
    }

    noticeAnswer(res.status);
    if (res.status === 204) return undefined as T;

    try {
        return (await res.json()) as T;
    } catch {
        return undefined as T;
    }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SimStats {
    totalSessions: number;
    activeSessions: number;
    totalLaps: number;
    totalDistanceKm: number;
    totalPlayTimeSeconds: number;
    highestSpeedKmh: number;
    lastSessionAt: string | null;
    bestLap: {
        lapTimeMs: number | null;
        track: string;
        carModel: string;
        lapNumber: number;
        sessionId: string;
    } | null;
}

export interface SimSession {
    /** The driver who recorded it. */
    userId?: string;
    id: string;
    carModel: string;
    track: string;
    driverName: string;
    sessionType: string;
    visibility: number;
    isActive: boolean;
    lapCount: number;
    bestLapMs: number;
    startedAt: string;
    endedAt?: string;
    clientVersion?: string | null;
    lastSeenAt?: string | null;
    source?: SimSource;
    trackId?: string | null;
    trackProfileId?: string | null;
    trackLengthM?: number | null;
    sessionKind?: string;
    schemaVersion?: number;
    carId?: string | null;
}

export interface SimLap {
    id: string;
    sessionId: string;
    lapNumber: number;
    lapTimeMs: number | null;
    sector1Ms: number | null;
    sector2Ms: number | null;
    sector3Ms: number | null;
    isValid: boolean;
    maxSpeedKmh: number;
    maxRpm: number;
    averageThrottle: number;
    averageBrake: number;
    fuelUsed: number;
    brakingScore: number | null;
    throttleScore: number | null;
    consistencyScore: number | null;
    recordedAt: string;
    kind?: LapKind;
    processingStatus?: string;
    hasTelemetry?: boolean;
    sectorsMs?: (number | null)[];
}

export interface SimSessionSummary {
    sessionId: string;
    totalLaps: number;
    validLaps: number;
    invalidLaps: number;
    bestLapMs: number | null;
    medianLapMs: number | null;
    worstLapMs: number | null;
    theoreticalBestMs: number | null;
    bestSector1Ms: number | null;
    bestSector2Ms: number | null;
    bestSector3Ms: number | null;
    timeLeftOnTableMs: number | null;
    consistencyStdDevMs: number | null;
    topSpeedKmh: number;
    averageFuelPerLap: number | null;
}

export interface SimLeaderboardRow {
    id: string;
    username: string;
    totalDistanceKm: number;
    totalLaps: number;
    totalSessions: number;
    highestSpeedKmh: number;
    totalPlayTimeSeconds: number;
    lastSessionAt: string | null;
}

export interface SimCompareResult {
    primary: { sessionId: string; lap: number | null; data: MultiChannelChartData };
    secondary: { sessionId: string; lap: number | null; data: MultiChannelChartData };
}

export interface LinkReleaseInfo {
    available: boolean;
    version: string | null;
    releasedAt: string | null;
    downloadUrl: string | null;
    sha256: string | null;
    sizeBytes: number | null;
    minWindowsBuild: string;
    changelog: { version: string; date: string | null; changes: string[] }[];
    /** HCR-014: "stable" or "beta" — the channel this release belongs to. */
    channel?: "stable" | "beta";
    minSupportedVersion?: string | null;
    velopackFeedUrl?: string;
}

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

export const getMyStats = () => request<SimStats>("/api/telemetry/me/stats");
export const getMySessions = () => request<SimSession[]>("/api/telemetry/sessions/me");
export const getSession = (id: string) => request<SimSession>(`/api/telemetry/sessions/${id}`);
export const getLaps = (id: string) => request<SimLap[]>(`/api/telemetry/sessions/${id}/laps`);
export const getSummary = (id: string) => request<SimSessionSummary>(`/api/telemetry/sessions/${id}/summary`);
export const getLiveSessions = () => request<SimSession[]>("/api/telemetry/live");
export const getLeaderboards = () => request<SimLeaderboardRow[]>("/api/telemetry/leaderboards");

export const getChannels = (id: string, channels?: string[]) =>
    request<MultiChannelChartData>(
        `/api/telemetry/sessions/${id}/channels${channels?.length ? `?channels=${channels.join(",")}` : ""}`
    );

export const getLapChart = (id: string, lap: number, channels?: string[]) =>
    request<MultiChannelChartData>(
        `/api/telemetry/sessions/${id}/laps/${lap}/chart${channels?.length ? `?channels=${channels.join(",")}` : ""}`
    );

export const compare = (
    id: string,
    against: string,
    opts: { lap?: number | null; againstLap?: number | null; channels?: string[] } = {}
) => {
    const params = new URLSearchParams({ against });
    if (opts.lap != null) params.set("lap", String(opts.lap));
    if (opts.againstLap != null) params.set("againstLap", String(opts.againstLap));
    if (opts.channels?.length) params.set("channels", opts.channels.join(","));
    return request<SimCompareResult>(`/api/telemetry/sessions/${id}/compare?${params}`);
};

export const setVisibility = (id: string, visibility: number) =>
    request<void>(`/api/telemetry/sessions/${id}/visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(visibility),
    });

export const deleteSession = (id: string) =>
    request<void>(`/api/telemetry/sessions/${id}`, { method: "DELETE" });

export const getLinkRelease = (channel: "stable" | "beta" = "stable") =>
    request<LinkReleaseInfo>(`/api/simracing/link/release${channel === "beta" ? "?channel=beta" : ""}`);

// ---------------------------------------------------------------------------
// Lap-telemetry API v2
// ---------------------------------------------------------------------------

function channelParams(opts?: { channels?: string[]; step?: number }) {
    const params = new URLSearchParams();
    if (opts?.channels?.length) params.set("channels", opts.channels.join(","));
    if (opts?.step != null) params.set("step", String(opts.step));
    return params;
}

export const getLapTelemetry = (lapId: string, opts?: { channels?: string[]; step?: number }) => {
    const qs = channelParams(opts).toString();
    return request<LapTelemetryDto>(`/api/telemetry/laps/${lapId}/telemetry${qs ? `?${qs}` : ""}`);
};

export const getSessionLapTelemetry = (
    sessionId: string,
    lapNumber: number,
    opts?: { channels?: string[]; step?: number }
) => {
    const qs = channelParams(opts).toString();
    return request<LapTelemetryDto>(
        `/api/telemetry/sessions/${sessionId}/laps/${lapNumber}/telemetry${qs ? `?${qs}` : ""}`
    );
};

export const getLapOverlay = (
    lapIds: string[],
    refLapId: string,
    opts?: { channels?: string[]; step?: number }
) => {
    const params = channelParams(opts);
    params.set("laps", lapIds.join(","));
    params.set("ref", refLapId);
    return request<LapOverlayDto>(`/api/telemetry/laps/overlay?${params}`);
};

export const getLapCorners = (lapId: string) => request<LapCornerDto[]>(`/api/telemetry/laps/${lapId}/corners`);

export const compareCorners = (lapIds: string[]) =>
    request<CornerCompareDto>(`/api/telemetry/laps/corners/compare?laps=${lapIds.join(",")}`);

export const getMyTracks = () => request<MyTrackDto[]>("/api/telemetry/tracks/me");

export const getTrackProfile = (profileId: string) =>
    request<TrackProfileDto>(`/api/telemetry/tracks/${profileId}`);

export const getMyTrackLaps = (
    profileId: string,
    opts?: {
        valid?: boolean;
        kind?: LapKind;
        car?: string;
        limit?: number;
        cursor?: string;
        includePublic?: boolean;
    }
) => {
    const params = new URLSearchParams();
    if (opts?.valid != null) params.set("valid", String(opts.valid));
    if (opts?.kind != null) params.set("kind", opts.kind);
    if (opts?.car != null) params.set("car", opts.car);
    if (opts?.limit != null) params.set("limit", String(opts.limit));
    if (opts?.cursor != null) params.set("cursor", opts.cursor);
    if (opts?.includePublic != null) params.set("includePublic", String(opts.includePublic));
    const qs = params.toString();
    return request<{ items: TrackLapListItemDto[]; nextCursor: string | null }>(
        `/api/telemetry/tracks/${profileId}/laps/me${qs ? `?${qs}` : ""}`
    );
};

export const reprocessLap = (sessionId: string, lapNumber: number) =>
    request<ReprocessStatusDto>(`/api/telemetry/sessions/${sessionId}/laps/${lapNumber}/reprocess`, {
        method: "POST",
    });

/** Re-runs the lap processor over the session's raw archive; `force` also redoes laps that already have telemetry. */
export const reprocessSession = (sessionId: string, force = false) =>
    request<ReprocessStatusDto>(`/api/telemetry/sessions/${sessionId}/reprocess${force ? "?force=true" : ""}`, {
        method: "POST",
    });

// ---------------------------------------------------------------------------
// Closed beta (Jan 2027)
// ---------------------------------------------------------------------------

/** Wire names, same as protocol-v2 `source`. */
export type BetaSim = "acc" | "ac" | "iracing" | "f1_25" | "f1_26";
export type BetaPlatform = "pc" | "ps5" | "xbox";
export type BetaInput = "wheel" | "pad";
export type BetaStatus = "pending" | "accepted" | "declined";

export const BETA_SIMS: { value: BetaSim; label: string }[] = [
    { value: "acc", label: "ACC" },
    { value: "f1_25", label: "EA F1 25" },
    { value: "f1_26", label: "EA F1 25 · 2026 Season Pack" },
    { value: "iracing", label: "iRacing" },
    { value: "ac", label: "Assetto Corsa" },
];

export const BETA_PLATFORMS: { value: BetaPlatform; label: string }[] = [
    { value: "pc", label: "PC" },
    { value: "ps5", label: "PS5" },
    { value: "xbox", label: "Xbox" },
];

export const BETA_INPUTS: { value: BetaInput; label: string }[] = [
    { value: "wheel", label: "Wheel" },
    { value: "pad", label: "Pad" },
];

export const BETA_NOTE_MAX = 500;

export interface BetaApplicationInput {
    sims: BetaSim[];
    platform: BetaPlatform;
    input: BetaInput;
    note?: string | null;
}

export interface BetaApplication extends BetaApplicationInput {
    id: string;
    note: string | null;
    status: BetaStatus;
    createdAt: string;
    updatedAt: string;
    reviewedAt: string | null;
}

export interface AdminBetaApplication extends BetaApplication {
    userId: string;
    username: string;
    email: string;
}

export interface AdminBetaApplicationList {
    items: AdminBetaApplication[];
    pending: number;
    accepted: number;
    declined: number;
}

/** The signed-in user's application, or `null` if they haven't applied yet. */
export async function getMyBetaApplication(): Promise<BetaApplication | null> {
    try {
        return await request<BetaApplication>("/api/simracing/beta/me");
    } catch (e) {
        if (e instanceof SimApiError && e.status === 404) return null;
        throw e;
    }
}

/** Create or update the application. Status is never sent: only an admin changes it. */
export const saveMyBetaApplication = (body: BetaApplicationInput) =>
    request<BetaApplication>("/api/simracing/beta/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });

/** Admin only. */
export const listBetaApplications = (status?: BetaStatus) =>
    request<AdminBetaApplicationList>(`/api/simracing/beta${status ? `?status=${status}` : ""}`);

/** Admin only. `pending` moves a reviewed application back to the queue. */
export const setBetaApplicationStatus = (id: string, status: BetaStatus) =>
    request<AdminBetaApplication>(`/api/simracing/beta/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
    });

// ---------------------------------------------------------------------------
// Formatting helpers (were duplicated inline across the section)
// ---------------------------------------------------------------------------

/** `1:23.45`, or an em dash when there is no time. */
export function formatLapTime(ms: number | null | undefined) {
    if (ms == null || ms <= 0) return "—";
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    const cs = Math.floor((ms % 1000) / 10);
    return `${m}:${s.toString().padStart(2, "0")}.${cs.toString().padStart(2, "0")}`;
}

/** Signed delta in seconds, e.g. `+0.312` / `-1.044`. */
export function formatDelta(ms: number | null | undefined) {
    if (ms == null || !Number.isFinite(ms)) return "—";
    const sign = ms > 0 ? "+" : ms < 0 ? "-" : "";
    return `${sign}${(Math.abs(ms) / 1000).toFixed(3)}`;
}

export function formatPlayTime(seconds: number) {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function formatBytes(bytes: number | null | undefined) {
    if (!bytes || bytes <= 0) return "—";
    const mb = bytes / (1024 * 1024);
    return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(1)} MB`;
}
