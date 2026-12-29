import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { PLAN_FEATURES } from "@/lib/plan-features";
import { PLANS } from "@/lib/plans";
import { isSceneName } from "@/lib/rig/timeline";
import { ARCHIVE, seasonText, seasonTitle } from "@/lib/site/archive";
import * as company from "@/lib/site/company";
import * as link from "@/lib/site/link";
import * as pricing from "@/lib/site/pricing";
import * as product from "@/lib/site/product";
import { SOCIAL, socialImage } from "@/lib/site/social";

const backend = (path: string) => readFileSync(join(process.cwd(), "../turn-one-backend", path), "utf8");
const everyWord = JSON.stringify([product, link, pricing, company, ARCHIVE]);

describe("every public page", () => {
  it("keeps to what we may say", () => {
    expect(everyWord).not.toMatch(/F1 26|\bDRS\b|Pirelli/);
    expect(everyWord).not.toMatch(/\bI’m the\b|solo|one person|side project|built by|headquartered/i);
    expect(everyWord).not.toMatch(/unlimited|guarantee|24 hours|official partner/i);
  });

  it("has a title and a description that fit a search result", () => {
    for (const { meta } of [product.PRODUCT, link.LINK, pricing.PRICING, company.COMPANY, company.CONTACT, ARCHIVE]) {
      expect(`${meta.title} | Turn One`.length, meta.title).toBeLessThanOrEqual(75);
      expect(meta.description.length, meta.title).toBeLessThanOrEqual(170);
    }
  });

  it("has its own picture for shared links", () => {
    expect(new Set(SOCIAL.map((s) => s.page)).size).toBe(SOCIAL.length);
    for (const { page, scene } of SOCIAL) {
      expect(isSceneName(scene), page).toBe(true);
      expect(socialImage(page)).toMatch(/^\/og-images\/\w+\.jpg$/);
    }
  });
});

describe("Product", () => {
  const note = (name: string) => product.PRODUCT_CHAPTERS.flatMap((c) => c.rows).find((r) => r.name === name)?.note;

  it("says which plan a feature needs, as the app decides it", () => {
    expect(["Other drivers’ laps", "Coaching tips", "Overlays", "Spectate"].map(note)).toEqual(Array(4).fill("Professional"));
    expect(product.PRODUCT_CHAPTERS[0].rows[5].text).toContain(String(PLAN_FEATURES.PRO.maxOverlayLaps));
  });

  it("keeps what isn't built apart", () => {
    const planned = product.PRODUCT_CHAPTERS.filter((c) => c.rows.some((r) => r.note === "Planned"));
    expect(planned).toHaveLength(1);
    expect(planned[0].rows.every((r) => r.note === "Planned")).toBe(true);
    expect(planned[0].text).toBe("Not built yet.");
  });
});

describe("Pricing", () => {
  const values = (name: string) => pricing.PRICING_ROWS.find((r) => r.name === name)?.values;

  it("has a value per plan on every line, the ones the app enforces", () => {
    for (const row of pricing.PRICING_ROWS) expect(row.values, row.name).toHaveLength(PLANS.length);
    expect(pricing.PRICING_PLANS.map((p) => p.price)).toEqual(["$0", "$9.99", "$19.99"]);
    expect(values("Laps side by side")).toEqual(["2", "8", "8"]);
    expect(values("Other drivers’ laps")).toEqual([false, true, true]);
    expect(values("Coach chat, when it launches")).toEqual([false, false, true]);
    expect(values("Tokens each month")).toEqual(PLANS.map((p) => String(p.tokens)));
  });

  it("doesn't sell what can't be bought yet", () => {
    expect(pricing.PRICING.text).toContain("aren’t on sale yet");
  });
});

describe("Contact", () => {
  it("asks for no more than the server takes", () => {
    const form = readFileSync(join(process.cwd(), "components/site-v2/contact-form.tsx"), "utf8");
    const dto = backend("Application/DTOs/ContactFormDto.cs");
    for (const [field, length] of [
      ["firstName", 100],
      ["lastName", 100],
      ["email", 255],
      ["company", 200],
      ["subject", 200],
      ["message", 2000],
    ] as const) {
      expect(form, field).toMatch(new RegExp(`name="${field}"[^/]*maxLength=\\{${length}\\}`));
      const property = field[0].toUpperCase() + field.slice(1);
      expect(dto, field).toMatch(new RegExp(`MaxLength\\(${length}\\)\\]\\s+public string\\??\\s+${property}\\b`));
    }
  });
});

describe("the archive", () => {
  it("counts in words that agree", () => {
    expect([seasonTitle(2025, 24), seasonTitle(2026, 1)]).toEqual(["2025, 24 races", "2026, 1 race"]);
    expect(seasonText(1)).toMatch(/^1 race weekend /);
  });
});
