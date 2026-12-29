import { describe, expect, it } from "vitest";

import { valueAt } from "@/lib/lap/lap";
import { LAP } from "@/lib/lap/sample";
import { follow, ghostAt, nobody, readTick, type Moment, type Reference } from "@/lib/live/follow";

const seconds = LAP.time[LAP.n - 1];
const REFERENCE: Reference = { name: "Your best", view: LAP, sectorsMs: [], timeMs: seconds * 1000 };

/** The recorded lap driven again at 20 moments a second, `slower` times as long. */
function* drive({ slower = 1, lap = 2, from = 0, hasDistance = true, lengthError = 1 } = {}): Generator<Moment> {
  for (let t = from; t < seconds * slower; t += 0.05) {
    const at = ghostAt(REFERENCE, t / slower);
    const share = t / slower / seconds;
    yield {
      ...readTick({ lap, speed: (valueAt(LAP, LAP.speed, at) / slower) * lengthError })!,
      timeS: t,
      distanceM: hasDistance ? at : 0,
      sector: share < 0.3 ? 0 : share < 0.6 ? 1 : 2,
    };
  }
}

function run(moments: Iterable<Moment>, start = nobody, reference: Reference | null = REFERENCE) {
  let live = start;
  let clock = 0;
  for (const m of moments) live = follow(live, m, (clock += 0.05), reference);
  return live;
}

const upTo = function* (moments: Iterable<Moment>, share: number) {
  for (const m of moments) {
    if (m.timeS > seconds * share) return;
    yield m;
  }
};

describe("the gap while you drive", () => {
  it("is nothing on the same lap", () => {
    const live = run(upTo(drive(), 0.5));
    expect(live.gapS).toBeCloseTo(0, 1);
    expect(live.trend).toBe(0);
  });

  it("grows on a slower one, and says so", () => {
    const live = run(upTo(drive({ slower: 1.03 }), 0.5));
    expect(live.gapS).toBeCloseTo(seconds * 0.5 * (0.03 / 1.03), 0);
    expect(live.trend).toBe(1);
    expect(run(upTo(drive({ slower: 0.97 }), 0.5)).trend).toBe(-1);
  });

  it("needs a reference, and is quiet in the pits", () => {
    expect(run(upTo(drive(), 0.2), nobody, null).gapS).toBeNull();
    const [first] = drive();
    expect(follow(nobody, { ...first, isInPit: true }, 0, REFERENCE).gapS).toBeNull();
  });

  it("works from speed when the sim doesn't count distance, better after one lap", () => {
    // A speedometer that reads 2 % low.
    const first = run(drive({ hasDistance: false, lengthError: 0.98 }));
    const second = run(upTo(drive({ hasDistance: false, lengthError: 0.98, lap: 3 }), 0.8), first);
    expect(Math.abs(second.atM! - ghostAt(REFERENCE, seconds * 0.8))).toBeLessThan(25);
    expect(Math.abs(second.gapS!)).toBeLessThan(0.5);
  });

  it("waits for the line when it joins half way round without distances", () => {
    const joined = run(upTo(drive({ hasDistance: false, from: 40 }), 0.6));
    expect([joined.atM, joined.gapS]).toEqual([null, null]);
    expect(run(upTo(drive({ from: 40 }), 0.6)).gapS).toBeCloseTo(0, 1);
  });
});

describe("the lap so far", () => {
  it("times the sectors it saw from the start", () => {
    const whole = run(upTo(drive(), 0.7));
    expect(whole.sectorsS[0]).toBeCloseTo(seconds * 0.3, 0);
    expect(whole.sectorsS[1]).toBeCloseTo(seconds * 0.3, 0);
    const joined = run(upTo(drive({ from: 20 }), 0.7));
    expect(joined.sectorsS[0]).toBeNull();
    expect(joined.sectorsS[1]).toBeCloseTo(seconds * 0.3, 0);
  });

  it("remembers the last lap and starts the next one clean", () => {
    const next = run(upTo(drive({ lap: 3 }), 0.1), run(drive()));
    expect(next.lastLap?.number).toBe(2);
    expect(next.lastLap?.timeS).toBeCloseTo(seconds, 0);
    expect(next.sectorsS).toEqual([]);
    expect(next.gapS).toBeCloseTo(0, 1);
  });

  it("keeps the last twelve seconds", () => {
    const { trail } = run(upTo(drive(), 0.5));
    expect(trail[trail.length - 1].atS - trail[0].atS).toBeGreaterThan(11.5);
    expect(trail[trail.length - 1].atS - trail[0].atS).toBeLessThan(13);
  });
});

describe("reading a tick", () => {
  it("takes the corners of the car in any shape", () => {
    const base = { lap: 1, speed: 100, throttle: 0.5 };
    const temps = [90, 91, 92, 93];
    expect(readTick({ ...base, tyreTemp: temps })!.tyreTemp).toEqual(temps);
    expect(readTick({ ...base, tyreTemp: { fl: 90, fr: 91, rl: 92, rr: 93 } })!.tyreTemp).toEqual(temps);
    expect(readTick({ ...base, tyreTemp_fl: 90, tyreTemp_fr: 91, tyreTemp_rl: 92, tyreTemp_rr: 93 })!.tyreTemp).toEqual(temps);
    expect(readTick({ ...base, tyreWear: [0, 0, 0, 0] })!.tyreWear).toBeNull();
    expect(readTick(base)).toMatchObject({ throttle: 50, distanceM: null, isInPit: false, isValid: null });
  });

  it("isn't fooled by something else", () => {
    for (const other of [null, 3, "tick", {}, { lap: 1 }]) expect(readTick(other)).toBeNull();
  });
});
