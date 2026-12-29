import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ANATOMY } from "@/lib/rig/anatomy";
import { isSceneName } from "@/lib/rig/timeline";
import { CHANNEL_META_V2 } from "@/lib/simracing/protocol";
import { towerRows } from "@/lib/site/board";
import * as home from "@/lib/site/home";
import * as shared from "@/lib/site/shared";
import { faqJsonLd, softwareJsonLd } from "@/lib/site/json-ld";
import { SOCIAL, socialImage } from "@/lib/site/social";
import { PLANS } from "@/lib/plans";

const backend = (path: string) => readFileSync(join(process.cwd(), "../turn-one-backend", path), "utf8");
const everyWord = JSON.stringify([home, shared]);

describe("what Home says about the lap", () => {
  it("comes from the recording", () => {
    expect(home.LOSSES.title).toBe("Three corners cost this one 2.48 seconds");
    expect(home.LOSSES.labels.map((l) => l.corner.name)).toEqual(["T8", "T1", "T7"]);
    expect(home.WORST.title).toBe("T8, too slow in the middle");
    expect(home.WORST.text).toBe("That corner alone cost 1.22 s, and most of it went on the way out.");
    expect([home.WORST.corner.minSpeed, home.WORST.corner.refMinSpeed]).toEqual([46, 62]);
    expect(home.TOOL.lap).toEqual({ name: "Paul Ricard, Ferrari 488 GT3", against: "Lap 2 against lap 3" });
  });

  it("matches the grid the server keeps", () => {
    expect(home.TOGETHER.text).toContain("every two metres");
    expect(backend("Application/Telemetry/LapResampler.cs")).toContain("const float StepM = 2f");
  });
});

describe("what Home says Link records", () => {
  it("is in the protocol, in those units", () => {
    const { speed, rpm, fuel, ers, clutch, throttle, ersMode, brakeTemp_fl } = CHANNEL_META_V2;
    expect([speed.unit, rpm.unit, fuel.unit, ers.unit]).toEqual(["km/h", "rpm", "L", "J"]);
    expect([clutch, throttle, ersMode, brakeTemp_fl].every(Boolean)).toBe(true);
    for (const scene of home.PARTS_SCENES) expect(isSceneName(scene.view)).toBe(true);
  });
});

describe("the sample board", () => {
  it("is in order, and only the driver's own time is real", () => {
    const times = home.SAMPLE_BOARD.map((r) => r.timeMs);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(home.SAMPLE_BOARD.filter((r) => r.isYou)).toHaveLength(1);
    expect(home.BOARD.sampleNote).toContain("samples");
    expect(towerRows(home.SAMPLE_BOARD)[2]).toEqual(["14", "You", "2:04.442", true]);
  });
});

describe("the checks behind a leaderboard lap", () => {
  it("are the ones we name", () => {
    const validator = backend("Application/Telemetry/LapValidator.cs");
    expect(home.BOARD.text).toContain("valid in the sim, full distance, sectors that add up");
    for (const reason of ["sim_invalid", "distance_short", "sector_sum_mismatch"]) expect(validator).toContain(`"${reason}"`);
  });
});

describe("the wording", () => {
  it("keeps to what we may say", () => {
    // The game is EA SPORTS F1 25; 2026 has no DRS; nobody else's marks; and a company, not a person.
    expect(everyWord).not.toMatch(/F1 26|\bDRS\b|Pirelli|\bFIA\b/);
    expect(everyWord).not.toMatch(/\bI\b|\bmy (?!laps)|solo|one person|built by/i);
    expect(JSON.stringify(ANATOMY)).not.toMatch(/F1 26|\bDRS\b|Pirelli/);
  });

  it("names every sim we support, and says which ones aren’t fully supported yet", () => {
    expect(shared.WORKS_WITH.rows.map((r) => r.name)).toEqual(["Assetto Corsa Competizione", "EA SPORTS F1 25", "iRacing", "Assetto Corsa"]);
    expect(shared.WORKS_WITH.rows.map((r) => r.text.split(":")[0])).toEqual([expect.stringMatching(/^Reads/), "Early support", "Early support", "Experimental"]);
    const sims = home.FAQ.items.find((q) => q.question === "Which sims work?")!.answer;
    expect(sims).toMatch(/F1 25 .* and iRacing have early support/);
    expect(shared.WORKS_WITH.rows[1].note).toBe("PC, PS5, Xbox");
  });
});

describe("what search engines and social sites get", () => {
  it("is the same as on the page", () => {
    const faq = faqJsonLd(home.FAQ.items);
    expect(faq.mainEntity.map((q) => q.name)).toEqual(home.FAQ.items.map((q) => q.question));
    const software = softwareJsonLd({ url: "https://example.com", image: socialImage("/"), description: home.HERO.text });
    expect(software.offers.map((o) => o.price)).toEqual(PLANS.map((p) => p.price));
  });

  it("has its pictures", () => {
    for (const { file } of SOCIAL) expect(existsSync(join(process.cwd(), "public/og-images", file)), file).toBe(true);
    expect(() => socialImage("/nowhere")).toThrow();
  });
});
