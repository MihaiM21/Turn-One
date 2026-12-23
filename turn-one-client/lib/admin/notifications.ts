/** Notifications admins send to drivers, as the server takes and lists them. */

import { request } from "@/lib/simracing/api";

import { sendJson } from "./words";

export const TYPES = [
  { value: "INFO", label: "Info" },
  { value: "SUCCESS", label: "Success" },
  { value: "WARNING", label: "Warning" },
  { value: "ERROR", label: "Error" },
] as const;
export type NotificationType = (typeof TYPES)[number]["value"];

export const PLAN_KEYS = [
  { value: "BASIC", label: "Basic" },
  { value: "PRO", label: "Pro" },
  { value: "ELITE", label: "Elite" },
];
export const ROLE_KEYS = [
  { value: "USER", label: "Users" },
  { value: "CONTENT_CREATOR", label: "Content creators" },
  { value: "ADMIN", label: "Admins" },
];

export type Audience = "ALL" | "PLAN" | "ROLE";

export interface SentNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  targetAudience: string;
  targetPlans: string | null;
  targetRoles: string | null;
  createdAt: string;
  createdByUsername: string;
}

export interface Draft {
  title: string;
  message: string;
  type: NotificationType;
  audience: Audience;
  plans: string[];
  roles: string[];
}

export const EMPTY_DRAFT: Draft = { title: "", message: "", type: "INFO", audience: "ALL", plans: [], roles: [] };

export const typeName = (type: string) => TYPES.find((t) => t.value === type)?.label ?? type;

/** `Everybody`, `Pro, Elite`. */
export function audienceLine(n: Pick<SentNotification, "targetAudience" | "targetPlans" | "targetRoles">): string {
  const keys = n.targetAudience === "PLAN" ? n.targetPlans : n.targetAudience === "ROLE" ? n.targetRoles : null;
  if (!keys) return "Everybody";
  const known = [...PLAN_KEYS, ...ROLE_KEYS];
  return keys
    .split(",")
    .map((key) => known.find((k) => k.value === key)?.label ?? key)
    .join(", ");
}

/**
 * Why a draft can't go. The server sends one with no plan or role picked to everybody, so that is
 * refused here.
 */
export function draftProblem(draft: Draft): string | null {
  if (!draft.title.trim() || !draft.message.trim()) return "Give it a title and a message.";
  if (draft.audience === "PLAN" && !draft.plans.length) return "Pick at least one plan.";
  if (draft.audience === "ROLE" && !draft.roles.length) return "Pick at least one role.";
  return null;
}

export const payloadOf = (draft: Draft) => ({
  title: draft.title,
  message: draft.message,
  type: draft.type,
  targetAudience: draft.audience,
  targetPlans: draft.audience === "PLAN" ? draft.plans : null,
  targetRoles: draft.audience === "ROLE" ? draft.roles : null,
});

export function findSent(sent: SentNotification[], search: string, type: string): SentNotification[] {
  const wanted = search.trim().toLowerCase();
  return sent.filter((n) => (!type || n.type === type) && (!wanted || n.title.toLowerCase().includes(wanted) || n.message.toLowerCase().includes(wanted)));
}

export const getSent = async () => (await request<{ data: SentNotification[] }>("/api/Notification/all")).data;
export const sendNotification = (draft: Draft) => request<{ success: boolean; message?: string }>("/api/Notification", sendJson("POST", payloadOf(draft)));
export const deleteNotification = (id: string) => request<unknown>(`/api/Notification/${id}`, { method: "DELETE" });
