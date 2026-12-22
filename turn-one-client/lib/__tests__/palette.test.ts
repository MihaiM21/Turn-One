import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { cssVariable, PALETTE, type PaletteColor } from "@/lib/palette";

const css = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8");
const names = Object.keys(PALETTE) as PaletteColor[];

/** WCAG 2 contrast ratio between two hex colours. */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("palette", () => {
  it.each(names)("%s has the same value in globals.css and a Tailwind name", (name) => {
    const variable = cssVariable(name);
    expect(css).toContain(`${variable}: ${PALETTE[name]};`);
    expect(css).toContain(`--color${variable.slice(1)}: var(${variable});`);
  });

  it.each(["lost", "gained", "bestText", "brake", "ink", "inkMid", "inkDim", "bone"] as PaletteColor[])(
    "%s is readable as text on a panel",
    (name) => {
      expect(contrast(PALETTE[name], PALETTE.panel)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
