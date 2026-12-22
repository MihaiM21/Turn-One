import { describe, expect, it } from "vitest";

import { searchScore } from "@/lib/search-score";

describe("search", () => {
  it("finds words in any order, in the title or beside it", () => {
    expect(searchScore("buy tokens", "Coin store", "Rewards tokens buy")).toBeGreaterThan(0);
    expect(searchScore("store coin", "Coin store")).toBeGreaterThan(0);
    expect(searchScore("coin garage", "Coin store")).toBe(0);
  });

  it("puts titles first", () => {
    const [start, inside, beside] = [searchScore("spec", "Spectate"), searchScore("tate", "Spectate"), searchScore("watch", "Spectate", "watch friends")];
    expect(start).toBe(1);
    expect(inside).toBeLessThan(start);
    expect(searchScore("live", "Live timing")).toBeGreaterThan(searchScore("live", "Your cockpit", "live telemetry"));
    expect(beside).toBeGreaterThan(0);
  });

  it("doesn't mind capitals and accents", () => {
    expect(searchScore("SAO", "São Paulo")).toBe(1);
    expect(searchScore("t8", "T8")).toBe(1);
  });

  it("shows everything before you type", () => expect(searchScore("  ", "Home")).toBe(1));
});
