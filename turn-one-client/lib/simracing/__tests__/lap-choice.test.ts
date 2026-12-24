import { describe, expect, it } from "vitest";

import { bestLap, compareQuery } from "@/lib/simracing/lap-choice";
import { isOutdated } from "@/lib/simracing/link-version";

const lap = (lapNumber: number, lapTimeMs: number | null, isValid = true) => ({ lapNumber, lapTimeMs: lapTimeMs as number, isValid });

describe("which lap", () => {
  it("is the best only when it counts and has a time", () => {
    expect(bestLap([lap(1, 90_000, false), lap(2, 95_000), lap(3, null)])?.lapNumber).toBe(2);
    expect(bestLap([lap(1, null)])).toBeNull();
  });

  it("opens an old comparison link on the latest valid lap against the best", () => {
    expect(compareQuery([lap(1, 95_000), lap(2, 90_000), lap(3, 93_000), lap(4, 99_000, false)])).toBe("lap=3&ref=2");
    expect(compareQuery([lap(1, 95_000)])).toBe("lap=1&ref=1");
    expect(compareQuery([])).toBe("");
  });
});

describe("a Link version", () => {
  it("is compared number by number", () => {
    expect(isOutdated("1.2.9", "1.2.10")).toBe(true);
    expect(isOutdated("v1.3", "1.2.10")).toBe(false);
    expect(isOutdated("1.2", "1.2.0")).toBe(false);
    expect(isOutdated("1.2-beta", "1.3")).toBe(false);
  });
});
