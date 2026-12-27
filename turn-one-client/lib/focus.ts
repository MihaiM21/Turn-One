import type { AuthUser } from "@/lib/auth";
import { request } from "@/lib/simracing/api";

/** What somebody comes to Turn One for. It decides what they see first; everything stays open to everybody. */
export type FocusId = "sim" | "f1" | "both";

export const FOCUSES: { id: FocusId; name: string; text: string }[] = [
  { id: "sim", name: "Sim racing", text: "I drive. Record my laps and show me where the time goes." },
  { id: "f1", name: "Formula 1", text: "I follow the races. Show me results, telemetry and plots." },
  { id: "both", name: "Both", text: "I drive, and I follow the races." },
];

/** Null when they were never asked: accounts from before the question. */
export const focusOf = (user: AuthUser | null | undefined): FocusId | null => FOCUSES.find((f) => f.id === user?.focus)?.id ?? null;

export const saveFocus = (focus: FocusId) =>
  request<void>("/api/user/focus", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focus }) });
