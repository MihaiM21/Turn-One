import { describe, expect, it } from "vitest";

import { resolveV2, V2_PARTS } from "@/lib/ui-v2";

describe("resolveV2", () => {
  it("follows the enabled list without an override", () => {
    expect([...resolveV2(undefined, ["shell"])]).toEqual(["shell"]);
    expect([...resolveV2("  ", [])]).toEqual([]);
  });

  it("turns everything on with `all`", () => {
    expect(resolveV2("all", []).size).toBe(V2_PARTS.length);
  });

  it("brings the header, footer and drawing along with any public page", () => {
    expect([...resolveV2("home", [])].sort()).toEqual(["home", "site"]);
    expect([...resolveV2("shell", [])]).toEqual(["shell"]);
  });

  it("brings the frame along with any app page", () => {
    expect([...resolveV2("lap", [])].sort()).toEqual(["lap", "shell"]);
  });

  it("keeps the training question somewhere when it leaves the page of the computers", () => {
    expect([...resolveV2("computers", [])].sort()).toEqual(["computers", "settings", "shell"]);
  });

  it("adds the named parts and ignores unknown names", () => {
    expect([...resolveV2("site, home,nope", ["shell"])].sort()).toEqual(["home", "shell", "site"]);
  });
});
