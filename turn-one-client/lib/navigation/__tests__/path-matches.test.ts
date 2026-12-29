import { describe, expect, it } from "vitest";

import { pathMatches } from "@/lib/navigation/path-matches";

describe("pathMatches", () => {
  it.each([
    ["/live", "/live", true],
    ["/live/x", "/live", true],
    ["/live2", "/live", false],
    ["/", "/", true],
    ["/dashboard", "/", false],
  ])("%s under %s: %s", (path, prefix, expected) => {
    expect(pathMatches(path, prefix)).toBe(expected);
  });
});
