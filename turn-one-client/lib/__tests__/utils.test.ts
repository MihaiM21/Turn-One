import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { cn } from "@/lib/utils";

const css = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");

describe("cn", () => {
  it("keeps the last of two sizes, corners and margins, whoever named them", () => {
    expect(cn("text-fine text-ink-mid", "text-body")).toBe("text-ink-mid text-body");
    expect(cn("text-title text-ink")).toBe("text-title text-ink");
    expect(cn("rounded-key", "rounded-card")).toBe("rounded-card");
    expect(cn("px-edge", "px-0")).toBe("px-0");
  });

  it("knows every size and corner the stylesheet adds", () => {
    const names = (kind: string) => [...new Set([...css.matchAll(new RegExp(`--${kind}-([a-z]+):`, "g"))].map((m) => m[1]))];
    for (const name of names("text")) expect(cn(`text-${name}`, "text-sm"), name).toBe("text-sm");
    for (const name of names("radius")) expect(cn(`rounded-${name}`, "rounded-md"), name).toBe("rounded-md");
    for (const name of names("spacing")) expect(cn(`px-${name}`, "px-1"), name).toBe("px-1");
  });
});
