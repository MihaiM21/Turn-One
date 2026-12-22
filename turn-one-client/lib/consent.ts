/**
 * The visitor's answer about analytics. Kept in this browser only: no answer means no analytics,
 * which is what our Cookie Policy promises.
 */
export const CONSENT_KEY = "t1.consent";

/** Ask again after a year. */
export const CONSENT_TTL_MS = 365 * 24 * 60 * 60 * 1000;

export type ConsentStatus =
  /** Not read yet (server render and first paint). */
  | "loading"
  | "unset"
  | "granted"
  | "denied";

export interface ConsentRecord {
  analytics: boolean;
  /** Epoch ms of the answer. */
  at: number;
}

export function parseConsent(raw: string | null | undefined, now = Date.now()): ConsentRecord | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ConsentRecord> | null;
    if (!v || typeof v.analytics !== "boolean" || typeof v.at !== "number") return null;
    return now - v.at > CONSENT_TTL_MS ? null : { analytics: v.analytics, at: v.at };
  } catch {
    return null;
  }
}

/** A Global Privacy Control signal counts as "no" until the visitor says otherwise here. */
export function consentStatus(record: ConsentRecord | null, privacyControl: boolean): Exclude<ConsentStatus, "loading"> {
  if (record) return record.analytics ? "granted" : "denied";
  return privacyControl ? "denied" : "unset";
}
