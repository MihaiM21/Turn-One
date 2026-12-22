import { afterEach, describe, expect, it, vi } from "vitest";

import { panelsOf, parseLayout, resized, without, withPanel, type Layout } from "@/lib/workbench/layout";
import { LEVELS, type PanelId } from "@/lib/workbench/levels";
import { savedLayout, saveLayout } from "@/lib/workbench/saved";

const ALL: PanelId[] = ["losses", "track", "traces", "corners", "laps", "pedals", "gears", "grip", "braking"];

/** Each split's shares, which have to fill it. */
const sums = (layout: Layout): number[] =>
  typeof layout === "string" ? [] : [layout.parts.reduce((s, p) => s + p.share, 0), ...layout.parts.flatMap((p) => sums(p.layout))];

describe("panels", () => {
  it.each(LEVELS)("any panel can be opened and closed on $name", ({ layout }) => {
    for (const id of ALL) {
      const open = withPanel(layout, id);
      expect(panelsOf(open)).toContain(id);
      expect(new Set(panelsOf(open)).size).toBe(panelsOf(open).length);
      expect(panelsOf(without(open, id)!)).not.toContain(id);
    }
  });

  it("closing the last one leaves nothing, and a lone panel loses its split", () => {
    expect(without("track", "track")).toBeNull();
    expect(without({ split: "row", parts: [{ share: 0.5, layout: "track" }, { share: 0.5, layout: "laps" }] }, "laps")).toBe("track");
  });

  it("a new panel goes to the emptier column", () => {
    const { layout } = LEVELS[1];
    const right = withPanel(layout, "corners");
    const both = withPanel(right, "grip");
    const [a, b] = typeof both === "string" ? [] : both.parts.map((p) => panelsOf(p.layout));
    expect([a, b]).toEqual([["losses", "laps", "grip"], ["track", "traces", "corners"]]);
  });

  it("a panel added to a column takes an even share", () => {
    const column: Layout = { split: "column", parts: [{ share: 0.7, layout: "a" }, { share: 0.3, layout: "b" }] };
    const next = withPanel(column, "c");
    expect(sums(next)[0]).toBeCloseTo(1);
    expect(typeof next === "string" ? 0 : next.parts[2].share).toBeCloseTo(1 / 3);
  });

  it("resizes one split and leaves the rest", () => {
    const { layout } = LEVELS[0];
    const next = resized(layout, [1], [0.25, 0.75]);
    expect(next).not.toBe(layout);
    expect(typeof next !== "string" && next.parts[0]).toEqual(typeof layout !== "string" && layout.parts[0]);
    const inner = typeof next !== "string" ? next.parts[1].layout : "";
    expect(typeof inner !== "string" && inner.parts.map((p) => p.share)).toEqual([0.25, 0.75]);
  });
});

describe("a layout kept in the browser", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("comes back as it was", () => {
    for (const { layout } of LEVELS) expect(parseLayout(JSON.parse(JSON.stringify(layout)), ALL)).toEqual(layout);
  });

  it.each([
    ["an unknown panel", "radio"],
    ["the same panel twice", { split: "row", parts: [{ share: 0.5, layout: "track" }, { share: 0.5, layout: "track" }] }],
    ["a share that isn't one", { split: "row", parts: [{ share: -1, layout: "track" }, { share: 0.5, layout: "laps" }] }],
    ["a split of one", { split: "row", parts: [{ share: 1, layout: "track" }] }],
    ["a missing part", { split: "row", parts: [null, { share: 0.5, layout: "laps" }] }],
    ["something else", 7],
    ["nothing", null],
  ])("is dropped for %s", (_, value) => expect(parseLayout(value, ALL)).toBeNull());

  it("is kept for each page and level, and survives blocked storage", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    });
    saveLayout("lap", "new", "track");
    expect(savedLayout("lap", "new", ALL)).toBe("track");
    expect(savedLayout("lap", "expert", ALL)).toBeNull();
    expect(savedLayout("home", "new", ALL)).toBeNull();
    saveLayout("lap", "new", null);
    expect(savedLayout("lap", "new", ALL)).toBeNull();

    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
    });
    expect(savedLayout("lap", "new", ALL)).toBeNull();
    expect(() => saveLayout("lap", "new", "track")).not.toThrow();
  });
});
