import { describe, expect, it } from "vitest";

import { RACE_STRATEGY_PLOTS } from "@/lib/plots/catalog/race-strategy";
import type { PlotFetchContext } from "@/lib/plots/types";

const plot = RACE_STRATEGY_PLOTS.find((p) => p.key === "race_gaps")!;

const line = (driver: string, from: number, gaps: (number | null)[]) => ({
  driver,
  team: "",
  color: "#fff",
  laps: gaps.map((gap_s, i) => ({ lap: from + i, gap_s })),
});

const figures = (data: unknown, reference = "leader") =>
  plot.stats!(data, { options: { reference } } as unknown as PlotFetchContext)!.map((s) => [s.label, s.value, s.sub].filter((x) => x !== undefined));

describe("the figures under Race Gaps", () => {
  it("say where counting starts when lap 1 is missing", () => {
    expect(figures([line("PIA", 2, [0, 0]), line("VER", 2, [0.4, 0.627])])).toEqual([
      ["Largest Gap", "+0.627s", "VER"],
      ["Average Gap", "0.314s"],
      ["Drivers", 2],
      ["Counted from", "Lap 2", "lap 1 is missing"],
    ]);
  });

  it("stop saying it once lap 1 is there", () => {
    expect(figures([line("VER", 1, [0, 0]), line("PIA", 1, [1.1, null])]).map(([label]) => label)).toEqual(["Largest Gap", "Average Gap", "Drivers"]);
  });

  it("never name a winner, also with a few drivers picked", () => {
    const text = JSON.stringify([figures([line("HAM", 2, [13.7]), line("LEC", 2, [14])]), figures([line("HAM", 2, [13.7])], "average")]);
    expect(text).not.toMatch(/first|win|penalt/i);
  });

  it("don't call a lead over the average pace a gap", () => {
    expect(figures([line("PIA", 1, [303.4]), line("HUL", 1, [-20])], "average")).toEqual([["Drivers", 2]]);
  });
});
