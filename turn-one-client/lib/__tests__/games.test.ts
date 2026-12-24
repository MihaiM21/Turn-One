import { describe, expect, it } from "vitest";

import { countdown, nextSession, racesAhead, sessionState } from "@/lib/games/calendar";
import { dnfProblem, filterPredictions, lapProblem, NO_PICKS, payout, pickLines, readStatus, toPrediction } from "@/lib/games/predictions";
import { panelForTab } from "@/lib/games/tabs";
import { PredictionStatus, type Prediction } from "@/types/game-types";

const weekend = (raceId: string, start: string, cancelled = false) => ({
  raceId,
  grandPrix: raceId,
  circuit: "c",
  country: "k",
  cancelled,
  sessions: [{ name: "Race", startTime: new Date(start), endTime: new Date(Date.parse(start) + 7_200_000) }],
});

const calendar = [weekend("a", "2026-03-01T10:00:00Z"), weekend("x", "2026-03-08T10:00:00Z", true), weekend("b", "2026-03-15T10:00:00Z")];

describe("race calendar", () => {
  it("takes the running session before the next one, and skips cancelled weekends", () => {
    expect(nextSession(calendar, new Date("2026-03-01T11:00:00Z"))?.weekend.raceId).toBe("a");
    expect(nextSession(calendar, new Date("2026-03-02T00:00:00Z"))?.weekend.raceId).toBe("b");
    expect(nextSession(calendar, new Date("2026-04-01T00:00:00Z"))).toBeNull();
  });

  it("offers only races that haven't started", () => {
    expect(racesAhead(calendar, new Date("2026-03-01T11:00:00Z")).map((r) => r.raceId)).toEqual(["b"]);
  });

  it("says where a session stands and how long to it", () => {
    const [race] = calendar[0].sessions;
    expect(sessionState(race, new Date("2026-03-01T09:00:00Z"))).toBe("ahead");
    expect(sessionState(race, new Date("2026-03-01T13:00:00Z"))).toBe("done");
    expect(countdown(race.startTime, new Date("2026-02-27T08:59:51Z"))).toBe("2 d 01 h 00 min 09 s");
    expect(countdown(race.startTime, new Date("2026-03-02T00:00:00Z"))).toBe("00 h 00 min 00 s");
  });
});

describe("predictions", () => {
  it("reads the status the server sends as a number", () => {
    expect(readStatus(0)).toBe(PredictionStatus.PENDING);
    expect(readStatus(3)).toBe(PredictionStatus.PARTIAL);
    expect(readStatus(PredictionStatus.WON)).toBe(PredictionStatus.WON);
  });

  it("splits waiting from settled", () => {
    const list = [{ status: PredictionStatus.PENDING }, { status: PredictionStatus.LOST }] as Prediction[];
    expect(filterPredictions(list, "pending")).toHaveLength(1);
    expect(filterPredictions(list, "settled")[0].status).toBe(PredictionStatus.LOST);
  });

  it("pays as the server does", () => {
    expect(payout(NO_PICKS)).toBe(120);
    expect(payout({ ...NO_PICKS, p1: "A", p2: "B", safetyCar: "no", dnfs: "0" })).toBe(240);
  });

  it("sends only what was picked, and keeps a zero and a no", () => {
    const sent = toPrediction({ ...NO_PICKS, raceId: "r", safetyCar: "no", dnfs: "0" }, { name: "R", start: new Date(0) });
    expect(sent).toMatchObject({ podiumP1: undefined, willThereBeASafetyCar: false, numberOfDnfs: 0, coinsWagered: 100 });
  });

  it("checks the typed numbers", () => {
    expect([lapProblem(""), lapProblem("70"), dnfProblem("0")]).toEqual([null, null, null]);
    expect(lapProblem("0")).not.toBeNull();
    expect(dnfProblem("21")).not.toBeNull();
    expect(dnfProblem("2.5")).not.toBeNull();
  });

  it("leaves out picks the server has as null", () => {
    expect(pickLines({ podiumP1: "A", firstRetirementLap: null as unknown as number, willThereBeASafetyCar: false } as Prediction)).toEqual([
      ["1st", "A"],
      ["Safety car", "no"],
    ]);
  });
});

describe("old ?tab= links", () => {
  it("finds the panel", () => {
    expect(panelForTab("my-predictions")).toBe("mine");
    expect(panelForTab("leaderboard")).toBe("standings");
    expect(panelForTab("constructor")).toBeNull();
    expect(panelForTab(null)).toBeNull();
  });
});
