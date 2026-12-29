import { describe, expect, it } from "vitest";

import { DOCS_PAGES } from "@/lib/docs";
import { ALL_SECTIONS } from "@/lib/navigation/app-nav";

describe("the Docs page", () => {
  it("only sends drivers to pages the app has", () => {
    const real = ALL_SECTIONS.flatMap((s) => s.pages.map((p) => p.href));
    for (const { name, href } of DOCS_PAGES) expect(real, name).toContain(href);
  });

  it("promises no live F1 data", () => {
    expect(JSON.stringify(DOCS_PAGES)).not.toMatch(/real.?time|latency|DRS/i);
  });
});
