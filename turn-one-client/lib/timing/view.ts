import type { MappedF1Data } from "@/lib/f1DataMapper";
import type { F1ConnectionStatus } from "@/lib/f1LiveDataService";

export type Driver = NonNullable<MappedF1Data["positions"]>[number];
export type Session = NonNullable<MappedF1Data["sessionInfo"]>;

/** Whether there is anything to show; the feed can answer with nothing at all. */
export const hasTiming = (data: MappedF1Data | null): data is MappedF1Data => Boolean(data?.sessionInfo || data?.positions?.length);

export const STATUS_WORD: Record<F1ConnectionStatus, string> = {
  connected: "Live",
  connecting: "Connecting …",
  disconnected: "Not connected",
  error: "Connection failed",
  "no-session": "No session",
  "proxy-unavailable": "Feed unavailable",
};

const PAYWALL = "Since October 2026, F1’s live timing needs a paid F1 TV login, so there is usually nothing here.";

/** What the page says when there is nothing to show. */
export const EMPTY_WORDS: Record<F1ConnectionStatus, string> = {
  connected: "Connected. Waiting for the first timing data …",
  connecting: "Loading live timing …",
  disconnected: "Not connected. Connect to see whether a session is on.",
  error: "We couldn’t connect to live timing. Check your connection and try again.",
  "no-session": `No F1 session is on right now. ${PAYWALL}`,
  "proxy-unavailable": `${PAYWALL} Your own sim sessions still stream live.`,
};

export type SessionKind = "qualifying" | "practice" | "race";

export function kindOf(type: string | undefined): SessionKind {
  if (type === "Qualifying" || type === "Sprint Shootout" || type === "Sprint Qualifying") return "qualifying";
  return type?.startsWith("Practice") ? "practice" : "race";
}

/** The last position that goes through. Those below it are out when the part ends. */
export function cutoffOf(kind: SessionKind, segment: Session["qualiSegment"]): number | null {
  if (kind !== "qualifying") return null;
  return segment === "Q1" ? 16 : segment === "Q2" ? 10 : null;
}

export const FLAG_WORD: Record<string, string> = { green: "Green flag", yellow: "Yellow flag", red: "Red flag", blue: "Blue flag" };

export const shortName = (driver: Pick<Driver, "driverName" | "driverNumber">) =>
  driver.driverName.split(" ").pop()?.slice(0, 3).toUpperCase() || driver.driverNumber;
