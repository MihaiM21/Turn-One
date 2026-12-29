/** Dates and sizes as the admin pages write them. */

import { format } from "date-fns";

/** `4 Mar`, with the year when it isn't this one. */
export function day(at: string, now = new Date()): string {
  const date = new Date(at);
  return format(date, date.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy");
}

export const dayAndTime = (at: string) => `${day(at)}, ${format(new Date(at), "HH:mm")}`;

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A whole number typed into a box. Null for anything else. */
export function wholeNumber(text: string): number | null {
  const typed = text.trim();
  if (!/^\d{1,9}$/.test(typed)) return null;
  return Number(typed);
}

export const sendJson = (method: "POST" | "PUT" | "PATCH", body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
