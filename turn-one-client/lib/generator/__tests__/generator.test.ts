import { describe, expect, it } from "vitest";

import { exportedLine, exportFilename, imagesLine } from "../export";
import { describeContext, driversUsed, groupPlots, onGrid, parseSaved } from "../setup";

const pick = { driver1: "VER", driver2: "HAM", multiDrivers: ["NOR", "ZZZ"] };

describe("parseSaved", () => {
  it("keeps only the words it knows", () => {
    expect(parseSaved('{"plotType":"laptime","year":"2025","session":3}')).toEqual({ plotType: "laptime", year: "2025", session: undefined });
  });
  it("is empty for nothing and for rubbish", () => {
    expect(parseSaved(null)).toEqual({});
    expect(parseSaved("{")).toEqual({});
    expect(parseSaved("4")).toEqual({});
  });
});

describe("groupPlots", () => {
  const plots = [
    { key: "a", title: "Top Speeds", description: "Fastest", category: "Speed & Pace" },
    { key: "b", title: "Laps", description: "Every lap time", category: "Lap Analysis" },
    { key: "c", title: "Pace", description: "Throttle", category: "Speed & Pace" },
  ];
  it("groups in the order given", () => {
    expect(groupPlots(plots, "").map((g) => [g.category, g.plots.map((p) => p.key)])).toEqual([
      ["Speed & pace", ["a", "c"]],
      ["Lap analysis", ["b"]],
    ]);
  });
  it("searches names and descriptions", () => {
    expect(groupPlots(plots, " LAP ").flatMap((g) => g.plots.map((p) => p.key))).toEqual(["b"]);
    expect(groupPlots(plots, "nothing")).toEqual([]);
  });
});

describe("drivers", () => {
  it("logs only the ones the plot uses", () => {
    expect(driversUsed({ kind: "none" }, pick)).toBeUndefined();
    expect(driversUsed({ kind: "pair" }, pick)).toBe("VER, HAM");
    expect(driversUsed({ kind: "single-optional" }, { ...pick, driver1: "all" })).toBeUndefined();
  });
  it("swaps a driver who isn't on the grid", () => {
    expect(onGrid(["LEC", "NOR"], pick)).toEqual({ driver1: "LEC", driver2: "NOR", multiDrivers: ["NOR"] });
    expect(onGrid(["VER", "HAM"], { ...pick, driver1: "all" }).driver1).toBe("all");
  });
  it("describes what a chart was made from", () => {
    const ctx = { year: 2025, eventName: "Italian Grand Prix", sessionName: "Race", sessionCode: "R", allDrivers: [], driver1: "VER", driver2: "VER", multiDrivers: [], options: {}, token: "" };
    expect(describeContext(ctx, { kind: "pair" })).toBe("2025 · Italian Grand Prix · Race · VER");
    expect(describeContext(ctx, { kind: "none" })).toBe("2025 · Italian Grand Prix · Race");
  });
});

describe("export words", () => {
  it("names a file", () => {
    expect(exportFilename({ event: "", session: "R", plot: "laptime", size: "story" })).toMatch(/^f1_r_laptime_story\.png$/i);
  });
  it("counts images", () => {
    expect(imagesLine(1, 2)).toBe("1 chart × 2 sizes = 2 images");
    expect(exportedLine(1, 0)).toBe("Downloaded 1 image.");
    expect(exportedLine(4, 1)).toBe("Downloaded 4 images in a zip. 1 chart had no data and was left out.");
  });
});
