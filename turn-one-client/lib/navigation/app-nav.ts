import type { FocusId } from "@/lib/focus";

import { pathMatches } from "./path-matches";

/**
 * The app menu. A section is one entry in the menu; its pages are tabs in the bar above them. Search
 * (Ctrl K) opens every page here. `__tests__/app-nav.test.ts` checks that no app page is left out.
 */
export interface AppPage {
  title: string;
  href: string;
  /** More words that find it in search. */
  words?: string;
  /** Opened from the page itself or from search, without a tab. */
  isQuiet?: boolean;
  plan?: "PRO";
}

export type SectionId =
  | "home"
  | "laps"
  | "live"
  | "leaderboards"
  | "archive"
  | "overlays"
  | "rewards"
  | "you"
  | "settings"
  | "link"
  | "admin";

export interface AppSection {
  id: SectionId;
  title: string;
  /** The first one is where the menu goes. */
  pages: AppPage[];
}

/** `{username}` is replaced with the signed-in driver's name. */
const YOUR_PAGE = "/simracing/drivers/{username}";

export const MENU: AppSection[] = [
  { id: "home", title: "Home", pages: [{ title: "Home", href: "/dashboard", words: "dashboard" }] },
  {
    id: "laps",
    title: "Laps",
    pages: [
      { title: "Sessions", href: "/simracing/sessions", words: "laps history recordings" },
      { title: "Analysis", href: "/simracing/analysis", words: "compare laps telemetry traces" },
      { title: "Coach", href: "/simracing/coach", words: "tips advice ai", plan: "PRO" },
      { title: "Sample lap", href: "/simracing/sessions/sample", words: "paul ricard example demo", isQuiet: true },
    ],
  },
  {
    id: "live",
    title: "Live",
    pages: [
      { title: "Your cockpit", href: "/simracing/live", words: "live telemetry now" },
      { title: "Spectate", href: "/simracing/spectate", words: "watch friends streams", plan: "PRO" },
    ],
  },
  { id: "leaderboards", title: "Leaderboards", pages: [{ title: "Leaderboards", href: "/simracing/leaderboards", words: "ranks times boards" }] },
  {
    id: "archive",
    title: "Formula 1",
    pages: [
      { title: "Latest session", href: "/latest", words: "news race result standings championship" },
      { title: "Calendar", href: "/schedule", words: "schedule next race countdown dates times 2027 weekend sprint testing" },
      { title: "Seasons", href: "/f1", words: "formula 1 races results" },
      { title: "Plot generator", href: "/generator", words: "charts graphs telemetry" },
      { title: "Live timing", href: "/live", words: "race f1 session" },
    ],
  },
  { id: "overlays", title: "Overlays", pages: [{ title: "Overlays", href: "/simracing/streamer", words: "obs stream browser source" }] },
  {
    id: "rewards",
    title: "Rewards",
    pages: [
      { title: "Rewards", href: "/rewards", words: "daily gift level xp coins" },
      { title: "Coin store", href: "/store", words: "tokens buy" },
      { title: "Games", href: "/games", words: "trivia play" },
      { title: "Race week", href: "/hub", words: "hub" },
      { title: "Predictions", href: "/predictions", words: "guess podium", isQuiet: true },
    ],
  },
];

export const ACCOUNT_MENU: AppSection[] = [
  { id: "you", title: "Your page", pages: [{ title: "Your page", href: YOUR_PAGE, words: "driver profile personal bests" }] },
  {
    id: "settings",
    title: "Settings",
    pages: [
      { title: "Settings", href: "/settings", words: "level units privacy" },
      { title: "Account", href: "/account", words: "email password plan profile settings" },
      { title: "Notifications", href: "/notifications", words: "messages alerts" },
      { title: "Docs", href: "/docs", words: "help guides manual" },
    ],
  },
];

/** Behind the connection status in the menu. */
export const LINK_SECTION: AppSection = {
  id: "link",
  title: "Turn One Link",
  pages: [
    { title: "Computers", href: "/link", words: "devices pair code connect" },
    { title: "Download and setup", href: "/simracing/download", words: "install guide sims" },
    { title: "Closed beta", href: "/simracing/beta", words: "apply application tester" },
  ],
};

export const ADMIN_SECTION: AppSection = {
  id: "admin",
  title: "Admin",
  pages: [
    { title: "Panel", href: "/admin" },
    { title: "Laps", href: "/admin/laps", words: "telemetry repair errors leaderboard" },
    { title: "Beta applications", href: "/admin/beta" },
    { title: "Catalog", href: "/admin/catalog", words: "tracks cars" },
    { title: "Backups", href: "/admin/backups", words: "export download database" },
    { title: "Usage", href: "/admin/usage", isQuiet: true },
    { title: "Media", href: "/admin/media", isQuiet: true },
    { title: "Notifications to drivers", href: "/admin/notifications", isQuiet: true },
    { title: "Prediction results", href: "/admin/predictions", isQuiet: true },
    { title: "Trivia questions", href: "/admin/trivia", isQuiet: true },
    { title: "Export graphs", href: "/admin/export-graphs", isQuiet: true },
  ],
};

/** Outside the app, but worth finding from it. */
export const ELSEWHERE: AppPage[] = [
  { title: "Support", href: "/contact", words: "help contact problem" },
  { title: "Plans", href: "/pricing", words: "pricing pro upgrade" },
];

/** On a phone: four sections, and the rest behind "More". */
const PHONE_TABS: Record<FocusId, SectionId[]> = {
  sim: ["home", "laps", "live", "leaderboards"],
  f1: ["home", "archive", "rewards", "laps"],
  both: ["home", "laps", "archive", "leaderboards"],
};

export const phoneTabsFor = (focus: FocusId | null): SectionId[] => PHONE_TABS[focus ?? "sim"];

/** What they come for is at the top; the rest keeps its order. */
export function menuFor(focus: FocusId | null): AppSection[] {
  if (focus === null || focus === "sim") return MENU;
  const first: SectionId[] = focus === "f1" ? ["home", "archive", "rewards"] : ["home", "laps", "archive"];
  return [...first.map((id) => MENU.find((s) => s.id === id)!), ...MENU.filter((s) => !first.includes(s.id))];
}

export const ALL_SECTIONS: AppSection[] = [...MENU, ...ACCOUNT_MENU, LINK_SECTION, ADMIN_SECTION];

/** The driver's own address in place of `{username}`; null while we don't know who they are. */
export const hrefFor = (page: AppPage, username: string | null | undefined): string | null =>
  !page.href.includes("{username}") ? page.href : username ? page.href.replace("{username}", encodeURIComponent(username)) : null;

/** The page a path belongs to: the closest one above it. */
export function findPage(path: string): { section: AppSection; page: AppPage } | null {
  let best: { section: AppSection; page: AppPage; length: number } | null = null;
  for (const section of ALL_SECTIONS) {
    for (const page of section.pages) {
      // Any driver's page belongs to "Your page".
      const prefix = page.href.replace("/{username}", "");
      if (pathMatches(path, prefix) && prefix.length > (best?.length ?? 0)) best = { section, page, length: prefix.length };
    }
  }
  return best && { section: best.section, page: best.page };
}

/** The tabs of a section, with the page you are on always among them. */
export const tabsOf = (section: AppSection, current?: AppPage): AppPage[] => {
  const tabs = section.pages.filter((page) => !page.isQuiet || page === current);
  return tabs.length > 1 ? tabs : [];
};
