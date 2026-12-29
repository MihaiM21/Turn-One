import { describe, expect, it } from "vitest";

import { findTargets, mergedLine, readSim, trackApproval, trackTargets } from "@/lib/admin/catalog";
import { refusal } from "@/lib/admin/media";
import { audienceLine, draftProblem, EMPTY_DRAFT, payloadOf } from "@/lib/admin/notifications";
import { EMPTY_RESULT, numberProblem, racesWith, resultsLine, resultsOf, type Prediction } from "@/lib/admin/predictions";
import { checkQuestion, findQuestions, NEW_QUESTION, type Question } from "@/lib/admin/trivia";
import { rangeBounds, readRange } from "@/lib/admin/usage";
import { fileSize, wholeNumber } from "@/lib/admin/words";

describe("figures typed and written", () => {
  it("reads whole numbers only", () => {
    expect([wholeNumber(" 12 "), wholeNumber("0"), wholeNumber(""), wholeNumber("-1"), wholeNumber("1.5")]).toEqual([12, 0, null, null, null]);
  });
  it("writes file sizes", () => {
    expect([fileSize(909), fileSize(2048), fileSize(3 * 1024 * 1024)]).toEqual(["909 B", "2.0 KB", "3.0 MB"]);
  });
});

describe("catalog", () => {
  it("starts on iRacing", () => {
    expect([readSim(null), readSim("all"), readSim("acc"), readSim("zzz")]).toEqual(["iracing", "all", "acc", "iracing"]);
  });
  it("offers only curated tracks, by name", () => {
    const targets = trackTargets([
      { slug: "spa", name: "Spa", country: "Belgium", lengthM: 7004, curated: true },
      { slug: "monza", name: "Monza", country: null, lengthM: null, curated: true },
      { slug: "new", name: "New", country: null, lengthM: null, curated: false },
    ]);
    expect(targets.map((t) => t.slug)).toEqual(["monza", "spa"]);
    expect(targets[1].detail).toBe("Belgium, 7.004 km");
    expect(findTargets(targets, "SP").map((t) => t.slug)).toEqual(["spa"]);
  });
  it("keeps what was left empty", () => {
    expect(trackApproval({ name: " Spa ", slug: "", country: "", lengthM: "abc", carClass: "" })).toEqual({ name: "Spa", slug: undefined, country: undefined, lengthM: undefined });
  });
  it("says what a merge moved", () => {
    expect(mergedLine("A", "B", { aliasesMoved: 1, lapsMoved: 2 })).toBe("Merged A into B: 1 alias and 2 laps moved.");
  });
});

describe("pictures", () => {
  it("refuses what the server would", () => {
    expect(refusal({ type: "text/plain", size: 1 })).toBeTruthy();
    expect(refusal({ type: "image/png", size: 6 * 1024 * 1024 })).toBeTruthy();
    expect(refusal({ type: "image/png", size: 100 })).toBeNull();
  });
});

describe("notifications", () => {
  const draft = { ...EMPTY_DRAFT, title: "T", message: "M" };
  it("won't send to some when none is picked, which would reach everybody", () => {
    expect(draftProblem({ ...draft, audience: "PLAN" })).toBeTruthy();
    expect(draftProblem({ ...draft, audience: "ROLE" })).toBeTruthy();
    expect(draftProblem({ ...draft, audience: "PLAN", plans: ["PRO"] })).toBeNull();
    expect(draftProblem(EMPTY_DRAFT)).toBeTruthy();
  });
  it("sends only the list the audience asks for", () => {
    expect(payloadOf({ ...draft, audience: "ROLE", plans: ["PRO"], roles: ["ADMIN"] })).toMatchObject({ targetAudience: "ROLE", targetPlans: null, targetRoles: ["ADMIN"] });
  });
  it("names who got it", () => {
    expect(audienceLine({ targetAudience: "PLAN", targetPlans: "PRO,ELITE", targetRoles: null })).toBe("Pro, Elite");
    expect(audienceLine({ targetAudience: "ALL", targetPlans: null, targetRoles: null })).toBe("Everybody");
  });
});

describe("prediction results", () => {
  const guess = (raceId: string): Prediction => ({ id: raceId, raceId, raceName: "Test Grand Prix", coinsWagered: 1, potentialPayout: 2, raceDateTime: "2027-03-07T00:00:00Z" });
  it("counts what waits on each race, on the calendar or not", () => {
    const races = racesWith([guess("2026-R1"), guess("2026-R1"), guess("elsewhere")]);
    expect(races.find((r) => r.id === "2026-R1")?.waiting).toHaveLength(2);
    expect(races.at(-1)).toMatchObject({ id: "elsewhere", place: "Not on the calendar" });
    // The 24 races of the season, without the test before it, and none of 2026 that is settled.
    expect(races).toHaveLength(26);
    expect(races.filter((r) => r.id.startsWith("2026")).map((r) => r.id)).toEqual(["2026-R1"]);
  });
  it("leaves out what wasn't filled in", () => {
    const form = { ...EMPTY_RESULT, podiumP1: "Lando Norris", numberOfDnfs: "0", safetyCar: "no" as const };
    expect(resultsOf(form)).toMatchObject({ numberOfDnfs: 0, willThereBeASafetyCar: false, firstRetirementLap: undefined });
    expect(resultsLine(form)).toBe("winner Lando Norris, 0 retirements, safety car no");
  });
  it("refuses numbers that can't be", () => {
    expect(numberProblem("firstRetirementLap", "0")).toBeTruthy();
    expect(numberProblem("numberOfDnfs", "0")).toBeNull();
    expect(resultsOf({ ...EMPTY_RESULT, numberOfDnfs: "99" })).toBeNull();
  });
});

describe("trivia", () => {
  const form = { ...NEW_QUESTION, question: "Q", optionA: "a", optionB: "b", optionC: "c", optionD: "d" };
  it("wants every answer and whole rewards", () => {
    expect(checkQuestion({ ...form, optionC: " " })).toHaveProperty("problem");
    expect(checkQuestion({ ...form, coinsReward: "" })).toHaveProperty("problem");
    expect(checkQuestion(form)).toMatchObject({ question: { coinsReward: 50, experienceReward: 25 } });
  });
  it("finds by text, category and difficulty", () => {
    const q = { id: "1", question: "Who won?", category: "History", difficulty: "Hard" } as Question;
    expect(findQuestions([q], { search: "hist", category: "", difficulty: "Hard" })).toHaveLength(1);
    expect(findQuestions([q], { search: "", category: "Rules", difficulty: "" })).toHaveLength(0);
  });
});

describe("usage", () => {
  it("shows 30 days unless the address says otherwise", () => {
    expect(readRange("nonsense").value).toBe("30d");
    expect(rangeBounds(readRange("7d"), new Date("2026-12-23T12:00:00Z")).from).toBe("2026-12-16T12:00:00.000Z");
  });
});
