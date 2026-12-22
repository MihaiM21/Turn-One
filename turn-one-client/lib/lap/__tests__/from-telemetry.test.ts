import { describe, expect, it } from "vitest";

import { isThere } from "@/lib/lap/channels";
import { GRID_M, isComparable, readChannel, stretches, viewSessionLap, type SessionLap } from "@/lib/lap/from-telemetry";
import { formatLapTime } from "@/lib/lap/format";
import { valueAt } from "@/lib/lap/lap";
import { SAMPLE_RECORDING } from "@/lib/lap/recording";
import { LAP } from "@/lib/lap/sample";
import { breakdown, firstToLook, headline, missing } from "@/lib/lap/words";
import type { LapCornerDto, LapTelemetryDto } from "@/lib/simracing/protocol";

const { channels, lap: timed, ref: other } = SAMPLE_RECORDING;
const n = channels.speed.length;

const corner = (c: Partial<LapCornerDto> & Pick<LapCornerDto, "entryM" | "apexM" | "exitM">, index: number): LapCornerDto =>
  ({ index, refIndex: null, name: null, direction: 1, isKink: false, brakingPointM: null, fullThrottleM: null, ...c }) as LapCornerDto;

const CORNERS = LAP.corners.map((c, i) => corner({ entryM: c.fromM + 60, apexM: c.apexM, exitM: Math.min(c.toM - 20, c.apexM + 60), brakingPointM: c.fromM }, i));

/** The recorded sample the way the server hands out a lap: pedals from 0 to 1, y up, milliseconds. */
function asDto(change: { channels?: LapTelemetryDto["channels"]; lapLengthM?: number; corners?: LapCornerDto[] } = {}, isRef = false): LapTelemetryDto {
  const time = isRef ? LAP.refTime : LAP.time;
  return {
    lapId: "",
    sessionId: "",
    lapNumber: isRef ? other.number : timed.number,
    stepM: GRID_M,
    sampleCount: n,
    lapLengthM: change.lapLengthM ?? (n - 1) * GRID_M,
    distanceSource: "LapDistance",
    quality: null,
    trackProfileId: null,
    profileVersion: null,
    corners: change.corners ?? CORNERS,
    channels: {
      speed: isRef ? channels.refSpeed : channels.speed,
      throttle: channels.throttle.map((v) => v / 100),
      brake: channels.brake.map((v) => v / 100),
      gear: channels.gear,
      posX: LAP.x.map((v) => v * LAP.metresPerUnit),
      posY: LAP.y.map((v) => -v * LAP.metresPerUnit),
      timeMs: time.map((t) => t * 1000),
      ...change.channels,
    },
    summary: { sectorsMs: isRef ? other.sectorsMs : timed.sectorsMs } as LapTelemetryDto["summary"],
  };
}

const lapOf = (telemetry = asDto()): SessionLap => ({ number: timed.number, timeMs: timed.timeMs, telemetry });
const refOf = (telemetry = asDto({}, true)): SessionLap => ({ number: other.number, timeMs: other.timeMs, telemetry });
const options = { track: "Paul Ricard", car: null, sim: "ACC", recordedAt: "", laps: [], refName: "your best lap", isRefBest: true };
const without = (...keys: string[]) => asDto({ channels: Object.fromEntries(keys.map((k) => [k, Array<null>(n).fill(null)])) });

describe("a lap from the server", () => {
  const view = viewSessionLap(lapOf(), refOf(), options)!;

  it("reads the same as the recording it came from", () => {
    expect(view.throttle.map(Math.round)).toEqual(LAP.throttle);
    expect(view.gapS).toBeCloseTo(LAP.gapS, 3);
    expect(view.lacks).toEqual([]);
    expect(view.corners.map((c) => [c.name, c.minSpeed, c.refMinSpeed])).toEqual(LAP.corners.map((c) => [c.name, c.minSpeed, c.refMinSpeed]));
    for (const at of [500, 2500, 5000]) expect(valueAt(view, view.lateralG, at)).toBeCloseTo(valueAt(LAP, LAP.lateralG, at), 0);
  });

  it("starts level and ends with the gap on the clock", () => {
    expect(view.delta[0]).toBeCloseTo(0, 5);
    expect(view.delta[n - 1]).toBeCloseTo(view.gapS, 2);
    expect(view.time[n - 1]).toBeCloseTo(timed.timeMs / 1000, 2);
  });

  it("puts a clock that started late back on the line", () => {
    const late = viewSessionLap(lapOf(asDto({ channels: { timeMs: LAP.time.map((t) => t * 1000 * 0.999 + 55) } })), refOf(), options)!;
    expect(late.time[0]).toBeCloseTo(0, 5);
    expect(late.time[n - 1]).toBeCloseTo(timed.timeMs / 1000, 2);
  });

  it("lines up laps that differ by a few metres", () => {
    const longer = viewSessionLap(lapOf(), refOf(asDto({ lapLengthM: (n - 1) * GRID_M + 6 }, true)), options)!;
    expect(longer.refNumber).toBe(other.number);
    expect(longer.delta[n - 1]).toBeCloseTo(longer.gapS, 1);
  });

  it("doesn't compare with a lap that went round twice", () => {
    const twice = asDto({ lapLengthM: n * GRID_M * 1.9 }, true);
    expect(isComparable(asDto(), twice)).toBe(false);
    const alone = viewSessionLap(lapOf(), refOf(twice), options)!;
    expect(alone.refNumber).toBeNull();
    expect(alone.delta.every((d) => d === 0)).toBe(true);
    expect(breakdown(alone)).toBe("Lap 2 and lap 3 aren’t the same length, so they can’t be compared.");
    expect(breakdown(viewSessionLap(lapOf(), null, options)!)).toMatch(/^Drive another full lap/);
  });

  it("is nothing when there are only a few samples", () => {
    expect(viewSessionLap(lapOf({ ...asDto(), sampleCount: 1 }), null, options)).toBeNull();
    expect(viewSessionLap(lapOf(without("speed")), null, options)).toBeNull();
  });
});

describe("what a sim leaves out", () => {
  it.each([
    [["brake"], ["brake"]],
    [["throttle", "gear"], ["throttle", "gear"]],
    [["posX", "posY"], ["track", "forces"]],
  ])("%j", (keys, lacks) => {
    const view = viewSessionLap(lapOf(without(...keys)), refOf(), options)!;
    expect(view.lacks).toEqual(expect.arrayContaining(lacks));
    expect(view.lacks).toHaveLength(lacks.length);
    // Nothing that ends up on screen may be NaN.
    for (const values of [view.x, view.y, view.lateralG, view.longitudinalG, view.brake, view.gear, view.trendRate]) expect(values.every(Number.isFinite)).toBe(true);
  });

  it("doesn't take a car that never moves for a position", () => {
    const still = asDto({ channels: { posX: Array(n).fill(0), posY: Array(n).fill(0) } });
    expect(viewSessionLap(lapOf(still), null, options)!.lacks).toContain("track");
  });

  it.each([
    ["the way ACC counts it", -1],
    ["the other way round", 1],
  ])("draws the circuit from where the car pointed, %s", (_, side) => {
    const heading = LAP.x.map((x, i) => {
      const k = (i + 1) % n;
      return Math.atan2(side * (LAP.x[k] - x), -(LAP.y[k] - LAP.y[i]));
    });
    const forces = { gLat: LAP.lateralG, gLong: LAP.longitudinalG };
    const view = viewSessionLap(lapOf(asDto({ channels: { posX: Array(n).fill(null), posY: Array(n).fill(null), heading, ...forces } })), null, options)!;
    // Not in a mirror: the lap starts and turns on the same side as the real one.
    const middle = (v: number[]) => (Math.max(...v) + Math.min(...v)) / 2;
    const far = 420;
    expect(Math.sign(view.x[far] - middle(view.x))).toBe(Math.sign(LAP.x[far] - middle(LAP.x)));
    expect(Math.sign(view.y[far] - middle(view.y))).toBe(Math.sign(LAP.y[far] - middle(LAP.y)));
    expect(view.lacks).not.toContain("track");
    const size = (v: number[]) => (Math.max(...v) - Math.min(...v)) * view.metresPerUnit;
    const real = (v: number[]) => (Math.max(...v) - Math.min(...v)) * LAP.metresPerUnit;
    expect(size(view.x) / real(LAP.x)).toBeCloseTo(1, 1);
    expect(size(view.y) / real(LAP.y)).toBeCloseTo(1, 1);
  });

  it("uses the forces the sim measured", () => {
    const view = viewSessionLap(lapOf(asDto({ channels: { gLat: Array(n).fill(1.5), gLong: Array(n).fill(-0.5) } })), null, options)!;
    expect(view.lateralG[100]).toBe(1.5);
  });

  it("fills gaps from the point before", () => {
    const dto = { ...asDto(), sampleCount: 4, channels: { speed: [null, 10, null, 30] } };
    expect(readChannel(dto, "speed")).toEqual([10, 10, 10, 30]);
    expect(readChannel(dto, "gear")).toBeNull();
  });

  it("says so", () => {
    expect(missing({ sim: "iRacing" }, "track")).toBe("iRacing didn’t send the car’s position on this lap.");
    const view = viewSessionLap(lapOf(without("brake")), null, options)!;
    expect([isThere(view, "brake"), isThere(view, "speed"), isThere(view, "gap")]).toEqual([false, true, false]);
  });
});

describe("the stretch a corner answers for", () => {
  const speed = Array.from({ length: 200 }, (_, i) => 200 - (i === 52 ? 100 : i === 75 ? 90 : 0));

  it("goes from the braking to the next corner, without kinks", () => {
    const list = [
      corner({ entryM: 480, apexM: 500, exitM: 540, brakingPointM: 400, refIndex: 0 }, 0),
      corner({ entryM: 600, apexM: 600, exitM: 620, isKink: true }, 1),
      corner({ entryM: 720, apexM: 740, exitM: 780, brakingPointM: 650, name: "La Source", refIndex: 4 }, 2),
    ];
    expect(stretches(list, speed, 1990)).toEqual([
      { apexM: 520, fromM: 400, toM: 650, turn: { fromM: 460, toM: 560 }, name: "T1", place: undefined },
      { apexM: 750, fromM: 650, toM: 1080, turn: { fromM: 700, toM: 800 }, name: "T5", place: "La Source" },
    ]);
  });

  it("counts for itself when two corners share a number", () => {
    const twice = [corner({ entryM: 480, apexM: 500, exitM: 540, refIndex: 6 }, 0), corner({ entryM: 720, apexM: 740, exitM: 780, refIndex: 6 }, 1)];
    expect(stretches(twice, speed, 1990).map((c) => c.name)).toEqual(["T1", "T2"]);
  });

  it("never starts before the corner in front of it, or runs past the line", () => {
    const [a, b] = stretches([corner({ entryM: 480, apexM: 500, exitM: 540 }, 0), corner({ entryM: 1800, apexM: 1900, exitM: 1980, brakingPointM: 300 }, 1)], speed, 1990);
    expect(b.fromM).toBeGreaterThan(a.apexM);
    expect(b.toM).toBe(1990);
  });
});

describe("in words", () => {
  const story = { number: 4, refNumber: 2, refName: "lap 2", isRefBest: false, gapS: 0.6, corners: LAP.corners };

  it("says which way the gap goes", () => {
    expect(headline(LAP)).toBe("Lap 2 is 1.96 s off your best.");
    expect(headline(story)).toBe("Lap 4 is 0.60 s slower than lap 2.");
    expect(headline({ ...story, gapS: -0.61 })).toBe("Lap 4 is 0.61 s quicker than lap 2.");
    expect(headline({ ...story, gapS: 0 })).toMatch(/exactly as long as lap 2/);
    expect(headline({ ...story, refNumber: null })).toBe("Lap 4 by itself.");
  });

  it("says what to look at first", () => {
    expect(firstToLook(LAP)).toEqual({ corner: 8, lead: "T8 is where to look first.", rest: "It cost 1.22 s on lap 2. T1 and T7 cost 1.26 s together." });
    expect(firstToLook({ ...story, corners: [] })).toEqual({ corner: null, lead: "Lap 4 is 0.60 s slower than lap 2.", rest: "No single corner cost much time." });
    expect(firstToLook({ ...story, refNumber: null })).toEqual({ corner: null, lead: "Lap 4 by itself.", rest: "" });
  });

  it("counts corners the way people do", () => {
    expect(breakdown(LAP)).toBe("Three corners cost 2.48 s. The rest was 0.52 s quicker.");
    const one = [{ ...LAP.corners[0], lossS: 0.5 }];
    expect(breakdown({ ...story, corners: one })).toBe("One corner cost 0.50 s. The rest was 0.10 s slower.");
    expect(breakdown({ ...story, corners: [] })).toBe("No single corner cost much time.");
  });
});

it("writes whole seconds without a gap in front", () => {
  expect([formatLapTime(92_000, 0), formatLapTime(5_000, 0), formatLapTime(65_400, 1)]).toEqual(["1:32", "0:05", "1:05.4"]);
});
