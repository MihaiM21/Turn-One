/** Links that let OBS follow the driver who made them, and nothing else. */

import { request, simApiBase } from "@/lib/simracing/api";

export interface OverlayLink {
  id: string;
  token: string;
  label: string | null;
  createdAt: string;
  expiresAt: string | null;
}

const PATH = "/api/simracing/overlay";

export const getOverlayLinks = () => request<OverlayLink[]>(`${PATH}/tokens`);

export const makeOverlayLink = (label: string) =>
  request<OverlayLink>(`${PATH}/tokens`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label, scopes: "cockpit,lap,leaderboard" }),
  });

export const removeOverlayLink = (id: string) => request<void>(`${PATH}/tokens/${id}`, { method: "DELETE" });

/** Trades a link for a key that opens the live feed for half an hour. Null when the link was switched off. */
export async function openOverlay(token: string): Promise<{ key: string; owner: string | null } | null> {
  // Without the account's own key: an overlay runs where nobody is signed in.
  const answer = await fetch(`${simApiBase()}${PATH}/exchange`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(`overlay ${answer.status}`);
  const { jwt, ownerUsername } = (await answer.json()) as { jwt: string; ownerUsername?: string | null };
  return { key: jwt, owner: ownerUsername ?? null };
}
