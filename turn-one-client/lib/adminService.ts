const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'https://backend.t1f1.com/api';

// ── Telemetry Token-Usage / Request Log ─────────────────────────────────────

export interface TelemetryUsagePoint {
    periodStart: string;
    tokensUsed: number;
    requestCount: number;
}

export interface TelemetryRequest {
    id: string;
    userId: string;
    username: string;
    plotType: string;
    year: number;
    eventName: string;
    session: string;
    drivers?: string | null;
    durationMs: number;
    success: boolean;
    tokensUsed: number;
    errorMessage?: string | null;
    createdAt: string;
}

export interface TelemetryRequestPage {
    items: TelemetryRequest[];
    page: number;
    pageSize: number;
    totalCount: number;
}

export interface TelemetryUsageCount {
    label: string;
    count: number;
}

export interface TelemetryUsageSummary {
    totalTokensUsed: number;
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageDurationMs: number;
    topPlotTypes: TelemetryUsageCount[];
    topUsers: TelemetryUsageCount[];
}

export interface TelemetryLogSettings {
    retentionDays: number;
    autoDeleteEnabled: boolean;
    updatedAt: string;
}

// ── Page Maintenance ───────────────────────────────────────────────────────

export interface PageStatusData {
    pageSlug: string;
    isDisabled: boolean;
    maintenanceMessage?: string;
}

/** Public — no token required. Used by client pages to check their own status. */
export const getPageStatus = async (slug: string): Promise<PageStatusData | null> => {
    try {
        const response = await fetch(`${API_URL}/pages/${slug}`);
        if (!response.ok) return null;
        return response.json();
    } catch (error) {
        console.error('Error fetching page status:', error);
        return null;
    }
};
