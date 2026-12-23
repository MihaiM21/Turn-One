/** Every account, for admins: what is asked of the server, and how the list is narrowed and written out. */

import { addMonths, format } from "date-fns";

import type { PageStatusData } from "@/lib/adminService";
import { request } from "@/lib/simracing/api";

import { day, sendJson } from "./words";

export const PLANS = ["Basic", "Pro", "Elite"] as const;
export const ROLES = ["User", "Content creator", "Admin"] as const;
export const CREATOR_ROLE = 1;
export const ADMIN_ROLE = 2;

export interface Account {
  id: string;
  email: string;
  username: string;
  role: number;
  plan: number;
  tokens: number;
  coins: number;
  createdAt: string;
  lastLogin: string | null;
  lastTokenRefillDate: string | null;
  creatorTokenAllowance: number | null;
}

export const SHOWS = ["all", "active", "quiet", "new"] as const;
export type Show = (typeof SHOWS)[number];
export const ORDERS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "name", label: "By name" },
  { value: "tokens", label: "Most tokens" },
  { value: "fewest", label: "Fewest tokens" },
] as const;
export type Order = (typeof ORDERS)[number]["value"];
export const PER_PAGE = [10, 25, 50, 100] as const;

export interface AccountFilters {
  search: string;
  /** Empty for any. */
  role: string;
  plan: string;
  show: Show;
  order: Order;
  per: number;
  page: number;
}

export function readAccountFilters(search: { get: (key: string) => string | null }): AccountFilters {
  const role = search.get("role") ?? "";
  const plan = search.get("plan") ?? "";
  const page = Number(search.get("page"));
  return {
    search: search.get("search") ?? "",
    role: ["0", "1", "2"].includes(role) ? role : "",
    plan: ["0", "1", "2"].includes(plan) ? plan : "",
    show: SHOWS.find((s) => s === search.get("show")) ?? "all",
    order: ORDERS.find((o) => o.value === search.get("order"))?.value ?? "newest",
    per: PER_PAGE.find((n) => String(n) === search.get("per")) ?? 50,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

const WEEK = 7 * 24 * 60 * 60 * 1000;
const isLately = (at: string | null, now: number) => !!at && new Date(at).getTime() > now - WEEK;

export const isShown: Record<Show, (account: Account, now: number) => boolean> = {
  all: () => true,
  active: (a, now) => isLately(a.lastLogin, now),
  quiet: (a, now) => !isLately(a.lastLogin, now),
  new: (a, now) => isLately(a.createdAt, now),
};

const joined = (a: Account) => new Date(a.createdAt).getTime();
const BY: Record<Order, (a: Account, b: Account) => number> = {
  newest: (a, b) => joined(b) - joined(a),
  oldest: (a, b) => joined(a) - joined(b),
  name: (a, b) => a.username.localeCompare(b.username),
  tokens: (a, b) => b.tokens - a.tokens,
  fewest: (a, b) => a.tokens - b.tokens,
};

/** Everything the filters leave, in order. The export writes all of it, the table one page. */
export function narrow(accounts: Account[], filters: AccountFilters, now = Date.now()): Account[] {
  const wanted = filters.search.trim().toLowerCase();
  return accounts
    .filter(
      (a) =>
        (!wanted || a.username.toLowerCase().includes(wanted) || a.email.toLowerCase().includes(wanted)) &&
        (!filters.role || a.role === Number(filters.role)) &&
        (!filters.plan || a.plan === Number(filters.plan)) &&
        isShown[filters.show](a, now),
    )
    .sort(BY[filters.order]);
}

export function totals(accounts: Account[], now = Date.now()) {
  const sum = (value: (a: Account) => number) => accounts.reduce((total, a) => total + value(a), 0);
  return {
    accounts: accounts.length,
    active: sum((a) => Number(isShown.active(a, now))),
    fresh: sum((a) => Number(isShown.new(a, now))),
    admins: sum((a) => Number(a.role === ADMIN_ROLE)),
    creators: sum((a) => Number(a.role === CREATOR_ROLE)),
    pro: sum((a) => Number(a.plan === 1)),
    elite: sum((a) => Number(a.plan === 2)),
    tokens: sum((a) => a.tokens),
    coins: sum((a) => a.coins),
  };
}

/** A spreadsheet runs a cell that starts like a formula, and drivers choose their own names. */
function cell(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function accountsCsv(accounts: Account[]): string {
  const rows = accounts.map((a) => [a.username, a.email, ROLES[a.role], PLANS[a.plan], a.tokens, a.coins, format(new Date(a.createdAt), "yyyy-MM-dd")]);
  return [["Username", "Email", "Role", "Plan", "Tokens", "Coins", "Created At"], ...rows].map((row) => row.map((v) => cell(v ?? "")).join(",")).join("\n");
}

/** Tokens come back a month after the last time. */
export function refillLine(lastRefill: string | null, now = new Date()): string {
  if (!lastRefill) return "Not set";
  const next = addMonths(new Date(lastRefill), 1);
  const days = Math.ceil((next.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Overdue";
  return days <= 3 ? `In ${days} ${days === 1 ? "day" : "days"}` : day(next.toISOString(), now);
}

export const mailLink = (email: string, subject: string, message: string) =>
  `mailto:${email}?subject=${encodeURIComponent(subject.trim())}&body=${encodeURIComponent(message.trim())}`;

const ROOT = "/api/admin";

export const getAccounts = () => request<Account[]>(`${ROOT}/users`);
export const setPlan = (id: string, planType: number) => request<void>(`${ROOT}/users/${id}/plan`, sendJson("PUT", { planType }));
export const setRole = (id: string, role: number) => request<void>(`${ROOT}/users/${id}/role`, sendJson("PUT", { role }));
export const setTokens = (id: string, tokens: number) => request<void>(`${ROOT}/users/${id}/tokens`, sendJson("PUT", tokens));
export const setCoins = (id: string, coins: number) => request<void>(`${ROOT}/users/${id}/coins`, sendJson("PUT", coins));
export const setAllowance = (id: string, tokenAllowance: number | null) => request<void>(`${ROOT}/users/${id}/creator-allowance`, sendJson("PUT", { tokenAllowance }));
export const deleteAccount = (id: string) => request<void>(`${ROOT}/users/${id}`, { method: "DELETE" });
/** Seen in the last 30 minutes. */
export const getOnlineCount = () => request<{ count: number }>(`${ROOT}/online-users`);

export const getPageStatuses = () => request<PageStatusData[]>(`${ROOT}/page-status`);
export const putPageStatus = (slug: string, isDisabled: boolean, maintenanceMessage: string) =>
  request<PageStatusData>(`${ROOT}/page-status/${slug}`, sendJson("PUT", { isDisabled, maintenanceMessage }));
