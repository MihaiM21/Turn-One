import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ACCOUNT_MENU, ALL_SECTIONS, ELSEWHERE, findPage, hrefFor, MENU, menuFor, phoneTabsFor, tabsOf } from "@/lib/navigation/app-nav";

/** Every address the app has, read from its folders. */
function routes(dir = "app/(dashboard)", path = ""): string[] {
  return readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "page.tsx") return [path || "/"];
    if (!entry.isDirectory() || entry.name.startsWith("_")) return [];
    return routes(`${dir}/${entry.name}`, /^\(.*\)$/.test(entry.name) ? path : `${path}/${entry.name}`);
  });
}

/** Pages about one thing, and the page that lists those things. */
const OPENED_FROM: Record<string, string> = {
  "/simracing/sessions/[id]": "/simracing/sessions",
  "/simracing/sessions/[id]/compare": "/simracing/sessions",
  "/simracing/spectate/[sessionId]": "/simracing/spectate",
};

const pages = ALL_SECTIONS.flatMap((s) => s.pages);
const listed = pages.map((p) => p.href.replace("{username}", "[username]"));

describe("the app menu", () => {
  it("leaves no page out", () => {
    const missing = routes().filter((r) => !listed.includes(r) && !(r in OPENED_FROM));
    expect(missing).toEqual([]);
  });

  it("lists pages that exist", () => {
    const real = new Set(routes());
    for (const href of [...listed, ...Object.values(OPENED_FROM)]) if (href !== "/f1") expect(real, href).toContain(href);
    for (const route of Object.keys(OPENED_FROM)) expect(real, route).toContain(route);
  });

  it("has each address once", () => {
    const all = [...listed, ...ELSEWHERE.map((p) => p.href)];
    expect(new Set(all).size).toBe(all.length);
  });

  it("is in the order of the plan", () => {
    expect(MENU.map((s) => s.title)).toEqual(["Home", "Laps", "Live", "Leaderboards", "Formula 1", "Overlays", "Rewards"]);
    expect(ACCOUNT_MENU.map((s) => s.title)).toEqual(["Your page", "Settings"]);
  });

  it("puts what somebody comes for first, and loses nothing", () => {
    const ids = (focus: Parameters<typeof menuFor>[0]) => menuFor(focus).map((s) => s.id);
    expect(ids("f1").slice(0, 3)).toEqual(["home", "archive", "rewards"]);
    expect(ids("both").slice(0, 3)).toEqual(["home", "laps", "archive"]);
    expect(ids(null)).toEqual(ids("sim"));
    for (const focus of ["sim", "f1", "both"] as const) {
      expect([...ids(focus)].sort()).toEqual(MENU.map((s) => s.id).sort());
      expect(phoneTabsFor(focus)).toHaveLength(4);
      for (const id of phoneTabsFor(focus)) expect(ids(focus)).toContain(id);
    }
  });
});

describe("finding the page you are on", () => {
  it.each([
    ["/dashboard", "home", "Home"],
    ["/simracing/sessions/8d1f/compare", "laps", "Sessions"],
    ["/simracing/sessions/sample", "laps", "Sample lap"],
    ["/simracing/drivers/somebody", "you", "Your page"],
    ["/link", "link", "Computers"],
    ["/live", "archive", "Live timing"],
    ["/latest", "archive", "Latest session"],
    ["/schedule", "archive", "Calendar"],
    ["/simracing/live", "live", "Your cockpit"],
    ["/admin", "admin", "Panel"],
    ["/admin/beta", "admin", "Beta applications"],
    ["/admin/laps", "admin", "Laps"],
    ["/admin/backups", "admin", "Backups"],
    ["/admin/trivia", "admin", "Trivia questions"],
  ])("%s", (path, section, title) => {
    const found = findPage(path);
    expect([found?.section.id, found?.page.title]).toEqual([section, title]);
  });

  it("doesn't guess", () => {
    expect(findPage("/lives")).toBeNull();
    expect(findPage("/simracing/drivers2")).toBeNull();
  });
});

it("a quiet page gets a tab only while you are on it", () => {
  const laps = MENU[1];
  expect(tabsOf(laps).map((p) => p.title)).toEqual(["Sessions", "Analysis", "Coach"]);
  expect(tabsOf(laps, laps.pages[3]).map((p) => p.title)).toContain("Sample lap");
  expect(tabsOf(MENU[0])).toEqual([]);
});

it("your page needs a name", () => {
  const [you] = ACCOUNT_MENU[0].pages;
  expect(hrefFor(you, "a b")).toBe("/simracing/drivers/a%20b");
  expect(hrefFor(you, null)).toBeNull();
});
