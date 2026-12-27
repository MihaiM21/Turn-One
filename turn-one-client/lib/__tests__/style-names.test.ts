import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** Drawn at a fixed size for OBS or for a picture, or older plots that keep their own look. */
const OWN_LOOK = ["__tests__", "app/overlay", "components/overlay/", "components/overlays/plates.tsx", "components/plot/", "components/dashboard/"];
/** The unit beside a very large number: a share of its size. */
const ALLOWED = ["components/home/home-page.tsx: text-[0.3em]"];

const BY_HAND = /(?<![\w-])(?:(?:bg|text|border|ring|stroke|fill|decoration)-\[#[^\]]+\]|text-\[[\d.]+(?:px|rem|em)\]|rounded-\[[\d.]+px\])/g;

const files = ["app", "components"].flatMap((folder) =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" }).map((name) => `${folder}/${name.replaceAll("\\", "/")}`),
);

describe("sizes, corners and colours", () => {
  it("come from app/globals.css by name", () => {
    const found = files
      .filter((file) => /\.tsx?$/.test(file) && !OWN_LOOK.some((part) => file.includes(part)))
      .flatMap((file) => (readFileSync(join(ROOT, file), "utf8").match(BY_HAND) ?? []).map((name) => `${file}: ${name}`));

    expect(found.filter((name) => !ALLOWED.includes(name))).toEqual([]);
  });
});
