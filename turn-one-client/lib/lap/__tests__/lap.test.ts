import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHANNELS } from "@/lib/lap/channels";
import { adviseCorner, cornerInShort, costliest, describeCorner, toneOf } from "@/lib/lap/corners";
import { formatLapTime, formatMetres, formatSigned, numberWord } from "@/lib/lap/format";
import { valueAt } from "@/lib/lap/lap";
import { panelsOf } from "@/lib/workbench/layout";
import { LEVELS } from "@/lib/workbench/levels";
import { SAMPLE_RECORDING } from "@/lib/lap/recording";
import { LAP } from "@/lib/lap/sample";
import { createLapStore } from "@/lib/lap/store";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("the sample lap", () => {
  it("has each corner's slowest point where it says", () => {
    let before = 0;
    for (const c of LAP.corners) {
      expect(c.fromM, c.name).toBeGreaterThanOrEqual(before);
      expect(c.apexM, c.name).toBeGreaterThan(c.fromM);
      expect(c.toM, c.name).toBeGreaterThan(c.apexM);
      expect(valueAt(LAP, LAP.speed, c.apexM), c.name).toBe(c.minSpeed);
      before = c.toM;
    }
  });

  it("splits the gap between corners without losing any of it", () => {
    for (const c of LAP.corners) expect(c.lossInS + c.lossOutS, c.name).toBeCloseTo(c.lossS, 1);
    for (const c of LAP.corners) expect(c.timeS - c.refTimeS, c.name).toBeCloseTo(c.lossS, 1);
    expect(LAP.gapS).toBeCloseTo(1.963, 3);
    expect(LAP.delta[LAP.n - 1]).toBeCloseTo(LAP.gapS, 1);
  });

  it("accounts for every second of the lap", () => {
    const seconds = SAMPLE_RECORDING.lap.timeMs / 1000;
    expect(sum(Object.values(LAP.pedals))).toBeCloseTo(seconds, 3);
    expect(sum(LAP.gears.map((g) => g.seconds))).toBeCloseTo(seconds, 3);
    expect(LAP.gears.map((g) => g.gear)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("starts its sectors where the timing did", () => {
    const [s1, s2] = SAMPLE_RECORDING.lap.sectorsMs;
    expect(valueAt(LAP, LAP.time, LAP.sectorsM[0])).toBeCloseTo(s1 / 1000, 2);
    expect(valueAt(LAP, LAP.time, LAP.sectorsM[1])).toBeCloseTo((s1 + s2) / 1000, 2);
  });

  it("finds real braking zones", () => {
    expect(LAP.zones.length).toBeGreaterThan(3);
    for (const z of LAP.zones) {
      expect(z.fromSpeed).toBeGreaterThan(z.toSpeed);
      expect(z.peakG).toBeGreaterThan(0);
      expect(z.peakG).toBeLessThan(3);
    }
  });

  it("points outwards all the way round", () => {
    for (let i = 0; i < LAP.n; i += 20) expect(Math.hypot(LAP.outward.x[i], LAP.outward.y[i])).toBeCloseTo(1);
  });
});

describe("what we say about corners", () => {
  const corner = (name: string) => LAP.corners.find((c) => c.name === name)!;

  it("ranks the ones that cost the most", () => {
    expect(costliest(LAP.corners).map((c) => [c.name, c.lossS])).toEqual([
      ["T8", 1.22],
      ["T1", 0.76],
      ["T7", 0.5],
    ]);
  });

  it("explains and advises from the numbers", () => {
    expect(describeCorner(corner("T8"))).toBe("Slowed to 46 km/h. Your best lap kept 62.");
    expect(cornerInShort(corner("T6"))).toMatch(/the same$/);
    expect(adviseCorner(corner("T8"))).toMatch(/^Most of it goes after the slowest point: \d\.\d\d s\..*aim for 62 km\/h there\.$/);
    expect(adviseCorner({ ...corner("T8"), lossS: 0, brakesBeforeM: null, minSpeed: 62 })).toBe("");
    expect([toneOf(0.5), toneOf(-0.5), toneOf(0.05)]).toEqual(["lost", "gained", "level"]);
  });
});

describe("numbers on screen", () => {
  it("read the same everywhere", () => {
    expect(formatLapTime(124442)).toBe("2:04.442");
    expect(formatLapTime(61007, 2)).toBe("1:01.01");
    expect([formatSigned(1.222), formatSigned(-0.09), formatSigned(0.001), formatSigned(-0.001)]).toEqual(["+1.22", "−0.09", "0.00", "0.00"]);
    expect(formatMetres(5530)).toBe("5 530 m");
    expect(numberWord(3)).toBe("Three");
  });

  it("fit their charts", () => {
    for (const channel of CHANNELS) {
      const { low, high, rules } = channel.scale(LAP);
      for (const v of channel.values(LAP)) {
        expect(v, channel.name).toBeGreaterThanOrEqual(low);
        expect(v, channel.name).toBeLessThanOrEqual(high);
      }
      for (const r of rules) expect(r.at > low && r.at < high, `${channel.name} ${r.label}`).toBe(true);
      expect(rules.length, channel.name).toBeLessThanOrEqual(5);
      expect(channel.read(LAP, 5530), channel.name).not.toContain("NaN");
    }
  });
});

describe("levels", () => {
  it("only add to the one before", () => {
    LEVELS.slice(1).forEach((level, i) => {
      for (const channel of LEVELS[i].channels) expect(level.channels, level.name).toContain(channel);
    });
  });

  it("show each panel once and fill the space", () => {
    for (const level of LEVELS) {
      const panels = panelsOf(level.layout);
      expect(new Set(panels).size, level.name).toBe(panels.length);
      const check = (layout: typeof level.layout) => {
        if (typeof layout === "string") return;
        expect(sum(layout.parts.map((p) => p.share)), level.name).toBeCloseTo(1);
        for (const part of layout.parts) check(part.layout);
      };
      check(level.layout);
      expect(panels).toContain("track");
      expect(panels).toContain("traces");
    }
  });
});

describe("moving around a lap", () => {
  const frames = new Map<number, FrameRequestCallback>();
  let now = 1000;
  let asked = 0;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      now += 50;
      const due = [...frames.values()];
      frames.clear();
      for (const f of due) f(now);
    }
  };
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => (frames.set(++asked, f), asked));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    frames.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("starts at the corner that cost the most", () => {
    expect(createLapStore(LAP).get()).toMatchObject({ at: 5530, corner: 0, from: 0, to: LAP.endM, level: "new", channels: ["speed"] });
  });

  it("goes to a corner and back", () => {
    const store = createLapStore(LAP, { isCalm: () => true });
    store.pick(1);
    expect(store.get()).toMatchObject({ corner: 1, at: 690, from: 400, to: 1150 });
    store.pick(1);
    expect(store.get()).toMatchObject({ corner: 0, from: 0, to: LAP.endM });
    store.step(-1);
    expect(store.get().corner).toBe(8);
    store.step(1);
    expect(store.get().corner).toBe(1);
  });

  it("glides there when motion is welcome", () => {
    const store = createLapStore(LAP);
    store.pick(1);
    run(0.1);
    expect(store.get().from).toBeGreaterThan(0);
    expect(store.get().from).toBeLessThan(400);
    run(1);
    expect(store.get()).toMatchObject({ from: 400, to: 1150 });
  });

  it("stays on the lap and never zooms to nothing", () => {
    const store = createLapStore(LAP, { isCalm: () => true });
    store.moveTo(1e6);
    expect(store.get().at).toBe(LAP.endM);
    store.zoom(LAP.endM - 5, LAP.endM + 500);
    expect(store.get().to).toBe(LAP.endM);
    store.zoom(100, 101);
    expect(store.get().to - store.get().from).toBe(160);
  });

  it("plays a picked corner once and stops", () => {
    const store = createLapStore(LAP, { isCalm: () => true });
    store.pick(1);
    store.togglePlay();
    expect(store.get()).toMatchObject({ playing: true });
    expect(store.get().at).toBeCloseTo(400, 0);
    run(10);
    expect(store.get().playing).toBe(false);
    expect(store.get().at).toBeCloseTo(1150, 0);
  });

  it("stops playing when you take over", () => {
    const store = createLapStore(LAP);
    store.togglePlay();
    run(0.5);
    store.moveTo(2000);
    run(0.5);
    expect(store.get()).toMatchObject({ playing: false, at: 2000 });
  });

  it("changes level with its traces, and lets each trace be switched", () => {
    const store = createLapStore(LAP);
    store.setLevel("expert");
    expect(store.get().channels).toHaveLength(7);
    store.toggleChannel("gap");
    expect(store.get().channels).not.toContain("gap");
    store.toggleChannel("gap");
    expect(store.get().channels).toContain("gap");
  });
});
