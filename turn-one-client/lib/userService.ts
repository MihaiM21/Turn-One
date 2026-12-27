import { holdUnauthorized, setAuthToken } from "@/lib/auth-utils";
import { PasswordChangeRequest, UserProfileUpdate } from "@/types/user-types";

// Use environment variable, or localhost for development, or the default production URL
const API_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 
  (process.env.NODE_ENV === 'development' ? 'http://localhost:5271/api' : 'https://backend.t1f1.com/api');


export const fetchWithAuth = async (endpoint: string, token: string, options: RequestInit = {}) => {

  try {
    const response = await fetch(`${API_URL}/${endpoint}`, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${token}`,
      },
    });
    
    if (!response.ok) {
      // Try to get a JSON error body, otherwise text
      let errorBody: any = null;
      try {
        errorBody = await response.json();
      } catch {
        try {
          errorBody = await response.text();
        } catch {
          errorBody = null;
        }
      }
      const message = errorBody && errorBody.message ? errorBody.message : `${response.status} ${response.statusText}`;
      throw new Error(`API error: ${message}`);
    }

    // No Content
    if (response.status === 204) {
      return null;
    }

    // Try parse JSON, but guard in case of empty body
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (err) {
      // Fallback to returning raw text
      return text;
    }
  } catch (error) {
    console.error(`API request failed for ${endpoint}:`, error);
    throw error;
  }
};

// User Account API functions
export const fetchUserProfile = async (token: string) => {
  return fetchWithAuth('auth/me', token);
}
export const updateUserProfile = async (token: string, profileData: UserProfileUpdate) => {
  const result = await fetchWithAuth('user/update-profile', token, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(profileData),
  });

  // Backend returns 204 No Content on success — normalize to ApiResponse shape
  if (result === null) {
    return { success: true } as any;
  }

  // Otherwise assume backend returned an ApiResponse-like object
  return result;
}

/** Same address as the server sees it: only another one asks for the password. */
export const isNewEmail = (saved: string, typed: string) => typed.trim() !== '' && typed.trim().toLowerCase() !== saved.trim().toLowerCase();

/** What the server said, without what `fetchWithAuth` puts in front of it. */
export const serverSentence = (error: unknown, otherwise: string) =>
  error instanceof Error && error.message.startsWith('API error: ') && !/^API error: \d{3} /.test(error.message)
    ? error.message.slice('API error: '.length)
    : otherwise;

export const fetchTokenStatus = async (token: string) => {
  return fetchWithAuth('subscription/token-status', token);
}

export const updateUserPreferences = async (token: string, preferences: any) => {
  // Note: User preferences endpoint doesn't exist in backend yet
  // This would need to be implemented
  return fetchWithAuth('user/preferences', token, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(preferences),
  });
}

/** Longer than a request that left with the old token takes to come back. */
const OLD_REQUESTS_MS = 10_000;

/**
 * A new password ends every sign-in, the one it is changed from too, so the answer has a new token for this
 * browser. What the page asked for with the old one in the meantime may be refused; that signs nobody out.
 */
export const changeUserPassword = async (token: string, passwordData: PasswordChangeRequest) => {
  const letGo = holdUnauthorized();
  try {
    const answer: { token: string } = await fetchWithAuth('user/change-password', token, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(passwordData),
    });
    setAuthToken(answer.token);
    setTimeout(letGo, OLD_REQUESTS_MS);
  } catch (error) {
    letGo();
    throw error;
  }
}

// Token Management API functions
export const consumeToken = async (token: string) => {
  return fetchWithAuth('subscription/consume-token', token, {
    method: 'POST',
  });
}

export interface TelemetryRequestLogPayload {
  plotType: string;
  year: number;
  eventName: string;
  session: string;
  drivers?: string;
  durationMs: number;
  success: boolean;
  tokensUsed: number;
  errorMessage?: string;
}

/**
 * Records a telemetry plot-generation attempt for admin usage analytics.
 * Fire-and-forget: never throws, so a logging failure can't break plot generation.
 */
export const logTelemetryRequest = async (token: string, payload: TelemetryRequestLogPayload) => {
  try {
    await fetchWithAuth('telemetry-usage/log', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Swallow — logging is best-effort and must not affect the user.
    console.warn('Failed to log telemetry request:', err);
  }
}

export const consumeTokens = async (token: string, amount: number) => {
  return fetchWithAuth('subscription/consume-tokens', token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(amount),
  });
}

/**
 * Buys a token pack. Only the pack id is sent — the token amount and coin cost
 * are resolved from the server-side catalog (Domain.Entities.TokenPack), so the
 * client cannot dictate the price.
 */
export const purchaseTokens = async (token: string, packId: string) => {
  return fetchWithAuth('Token/purchase', token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ packId }),
  });
}

export const claimStarterPack = async (token: string) => {
  return fetchWithAuth('Token/claim-starter-pack', token, {
    method: 'POST',
  });
}

export const getStarterPackStatus = async (token: string) => {
  return fetchWithAuth('Token/starter-pack-status', token);
}

// Plan Management API functions
export const upgradePlan = async (token: string, newPlan: string) => {
  return fetchWithAuth('subscription/upgrade', token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(newPlan),
  });
}

export const downgradePlan = async (token: string, newPlan: string) => {
  return fetchWithAuth('subscription/downgrade', token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(newPlan),
  });
}

