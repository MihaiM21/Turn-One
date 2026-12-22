import { describe, expect, it } from "vitest";

import { resolveV2, V2_PARTS } from "@/lib/ui-v2";

describe("resolveV2", () => {
  it("follows the enabled list without an override", () => {
    expect([...resolveV2(undefined, ["home"])]).toEqual(["home"]);
    expect([...resolveV2("  ", [])]).toEqual([]);
  });

  it("turns everything on with `all`", () => {
    expect(resolveV2("all", []).size).toBe(V2_PARTS.length);
  });

  it("adds the named parts and ignores unknown names", () => {
    expect([...resolveV2("site, home,nope", ["lap"])].sort()).toEqual(["home", "lap", "site"]);
  });
});
