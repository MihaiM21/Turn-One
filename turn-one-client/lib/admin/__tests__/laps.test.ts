import { describe, expect, it } from "vitest";

import {
  BOARD_REASONS,
  boardLine,
  checkForm,
  filterQuery,
  formatTime,
  formOf,
  LAP_PROBLEMS,
  NO_FILTERS,
  parseTime,
  problemFigures,
  PROBLEMS,
  problemText,
  readFilters,
  repairLine,
  shortestLapMs,
  summaryLine,
  type AdminLap,
  type LapFilters,
  type RepairJob,
} from "@/lib/admin/laps";
import { SimApiError } from "@/lib/simracing/api";
import { KMH } from "@/lib/units";

const lap: AdminLap = {
  id: "l1",
  sessionId: "s1",
  driver: { id: "d1", username: "driver" },
  sim: "acc",
  track: "Paul Ricard",
  car: "Car",
  lapNumber: 4,
  lapTimeMs: 125_612,
  sectorsMs: [34_720, 45_000, 46_180],
  isValid: true,
  kind: "Flying",
  status: "processed",
  error: "It broke.",
  recordedAt: "2026-12-01T10:00:00Z",
  distanceM: 4120,
  trackLengthM: 5842,
  maxSpeedKmh: 512,
  corners: 0,
  hasTelemetry: true,
  processorVersion: 2,
  sessionBestMs: 126_000,
  board: { isEligible: false, reasons: ["sim_invalid"] },
  isExcluded: false,
  problems: [...LAP_PROBLEMS],
  edit: null,
};

describe("lap times", () => {
  it.each([
    ["2:05.612", 125_612],
    ["2:05.6", 125_600],
    ["65.4", 65_400],
    ["34.720", 34_720],
    [" 1:00 ", 60_000],
  ])("reads %s", (text, ms) => expect(parseTime(text)).toBe(ms));

  it.each(["1:02:03.4", "abc", "2:75.000", "2:5.0", "-3", "1.2345", "2,5"])("refuses %s", (text) => expect(parseTime(text)).toBeUndefined());

  it("reads nothing as no time", () => {
    expect(parseTime("")).toBeNull();
    expect(parseTime("  ")).toBeNull();
  });

  it("reads back what it writes", () => {
    for (const ms of [1, 999, 34_720, 59_999, 60_000, 125_612, 3_600_000]) expect(parseTime(formatTime(ms)), String(ms)).toBe(ms);
  });
});

describe("changing a lap by hand", () => {
  it("sends what the form says", () => {
    expect(checkForm(formOf(lap), lap.trackLengthM).change).toEqual({ lapTimeMs: 125_612, sectorsMs: [34_720, 45_000, 46_180], isValid: true, kind: "Flying" });
  });

  it("names the field that is wrong", () => {
    const { problems, change } = checkForm({ ...formOf(lap), time: "2:xx", sectors: ["", "0", "1:00:00"], isValid: false }, null);
    expect(change).toBeNull();
    expect(problems.time).toBeDefined();
    expect(problems.sectors.map(Boolean)).toEqual([false, true, true]);
  });

  it("holds a valid lap to the server's rule", () => {
    expect(shortestLapMs(null)).toBe(20_000);
    expect(shortestLapMs(7004)).toBe(70_040);
    expect(checkForm({ ...formOf(lap), time: "0:30.000" }, 5842).problems.time).toContain("58.420");
    expect(checkForm({ ...formOf(lap), kind: "OutLap" }, 5842).problems.kind).toBeDefined();
    expect(checkForm({ ...formOf(lap), time: "0:30.000", kind: "OutLap", isValid: false }, 5842).change).not.toBeNull();
  });
});

describe("words", () => {
  it("has them for every problem", () => {
    for (const problem of LAP_PROBLEMS) {
      expect(PROBLEMS[problem].short).toBeTruthy();
      expect(PROBLEMS[problem].sentence).toMatch(/\.$/);
      expect(() => problemFigures(problem, lap, KMH)).not.toThrow();
    }
  });

  it("shows the figures", () => {
    expect(problemFigures("sectors", lap, KMH)).toBe("The sectors make 2:05.900, the lap says 2:05.612.");
    expect(problemFigures("distance", lap, KMH)).toBe("4 120 m of 5 842 m.");
    expect(problemFigures("failed", lap, KMH)).toBe("It broke.");
    expect(problemFigures("speed", lap, KMH)).toBe("Top speed 512 km/h.");
  });

  it("has every reason a lap can be kept off the leaderboards", () => {
    // LapValidator's reasons, then the ones the leaderboard adds.
    const reasons = ["not_processed", "sim_invalid", "not_flying_lap", "no_lap_time", "sector_sum_mismatch", "distance_short", "distance_long", "speed_implausible", "time_implausible", "unknown_track", "unknown_car", "excluded_by_admin"];
    for (const reason of reasons) expect(BOARD_REASONS[reason], reason).toBeTruthy();
    expect(boardLine(lap)).toBe("Doesn’t count: the lap isn’t valid");
    expect(boardLine({ ...lap, board: null })).toBe("Never checked");
    expect(boardLine({ ...lap, isExcluded: true })).toBe("Taken off by an admin");
  });

  it("sums up the laps", () => {
    const base = { problems: [], lostUploads: 0, rawData: { isReachable: true, problem: null } };
    expect(summaryLine({ ...base, totalLaps: 4212, lapsWithProblems: 31 })).toBe("4 212 laps, 31 with a problem.");
    expect(summaryLine({ ...base, totalLaps: 1, lapsWithProblems: 0 })).toBe("No problems in 1 lap.");
    expect(summaryLine({ ...base, totalLaps: 0, lapsWithProblems: 0 })).toBe("No laps yet.");
  });

  it("says how a repair goes", () => {
    const job: RepairJob = { id: "j", state: "running", total: 310, done: 120, fixed: 96, improved: 1, unchanged: 3, failed: 0, results: [], startedAt: "", finishedAt: null, problem: null };
    expect(repairLine(job)).toBe("Repairing 120 of 310: 96 fixed, 4 left as they were");
    expect(repairLine({ ...job, state: "done", done: 12, fixed: 9, improved: 0, unchanged: 2, failed: 1 })).toBe("Repaired 12 laps: 9 fixed, 2 can’t be, 1 failed.");
  });

  it("keeps the server's sentence, not its status line", () => {
    expect(problemText(new SimApiError(409, "A repair is running."))).toBe("A repair is running.");
    const full = "A backup needs about 6 GB and the server has 2 GB free.";
    expect(problemText(new SimApiError(409, full), "The backup didn’t start.")).toBe(full);
    expect(problemText(new SimApiError(404, "404 Not Found"), "Not here.")).toBe("Not here.");
    expect(problemText(new TypeError("Failed to fetch"))).toContain("couldn’t reach");
  });
});

describe("the address", () => {
  const read = (query: string) => readFilters(new URLSearchParams(query));

  it("is empty for the usual view", () => {
    expect(filterQuery(NO_FILTERS)).toBe("");
    expect(read("")).toEqual(NO_FILTERS);
  });

  it("comes back as it was", () => {
    const filters: LapFilters = { problem: "failed", sim: "f1_25", search: "monza", sort: "fastest", page: 2 };
    expect(read(filterQuery(filters, "abc"))).toEqual(filters);
    expect(filterQuery(filters, "abc")).toContain("lap=abc");
  });

  it("ignores what it can't mean", () => {
    expect(read("problem=nope&sim=gt&sort=up&page=-3")).toEqual(NO_FILTERS);
    expect(read("problem=any&page=1.5")).toEqual({ ...NO_FILTERS, problem: "any" });
  });
});
