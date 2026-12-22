import { describe, expect, it } from "vitest";

import { SAMPLE_RECORDING } from "@/lib/lap/recording";
import { projectSample, type CloudState } from "@/lib/rig/cloud";
import { createStore, pickPart, stepTour, tourPart, tourPlaying } from "@/lib/rig/controls";
import { ANATOMY } from "@/lib/rig/anatomy";
import { lapSeconds, metresAt, sampleAt, valueAt } from "@/lib/lap/lap";
import { LAP } from "@/lib/lap/sample";
import { HALF_FOV, lookAt, multiply, perspective } from "@/lib/rig/math";
import { advance, startLights, startMotion } from "@/lib/rig/motion";
import { ROAD_STRIDE, roadLines } from "@/lib/rig/road";
import { isSceneName, momentAt } from "@/lib/rig/timeline";
import { blendViews, frameView, VIEW_NAMES, viewNamed } from "@/lib/rig/views";

describe("the lap", () => {
  it("takes as long as it did", () => {
    expect(lapSeconds(LAP)).toBeCloseTo(SAMPLE_RECORDING.lap.timeMs / 1000, 3);
  });

  it("goes from seconds to metres and never backwards", () => {
    expect(metresAt(LAP, -1)).toBe(0);
    expect(metresAt(LAP, 1e6)).toBe((LAP.n - 1) * LAP.stepM);
    let before = -1;
    for (let t = 0; t < lapSeconds(LAP); t += 0.5) {
      const metres = metresAt(LAP, t);
      expect(metres).toBeGreaterThan(before);
      before = metres;
    }
    expect(sampleAt(LAP, LAP.time[300])).toBe(300);
    expect(valueAt(LAP, LAP.speed, 305)).toBeCloseTo((LAP.speed[30] + LAP.speed[31]) / 2);
  });

  it("holds the gear while the box is between two", () => {
    expect(SAMPLE_RECORDING.channels.gear).toContain(0);
    expect(LAP.gear.slice(1)).not.toContain(0);
  });

  it("has g-forces a GT3 car can reach", () => {
    expect(Math.max(...LAP.lateralG.map(Math.abs))).toBeGreaterThan(1);
    expect(Math.max(...LAP.lateralG.map(Math.abs))).toBeLessThan(4);
    expect(Math.min(...LAP.longitudinalG)).toBeGreaterThan(-3);
  });
});

describe("the car", () => {
  it("drives the same at any frame rate", () => {
    const drive = (fps: number) => {
      let car = startMotion(LAP, 20);
      for (let i = 0; i < fps * 6; i++) car = advance(LAP, car, 1 / fps);
      return car;
    };
    const [slow, fast] = [drive(30), drive(144)];
    expect(slow.distanceM).toBeCloseTo(fast.distanceM, 3);
    expect(slow.steer).toBeCloseTo(fast.steer, 2);
  });

  it("starts again after the line and stands still while paused", () => {
    const car = advance(LAP, startMotion(LAP, lapSeconds(LAP) - 0.5), 1);
    expect(car.seconds).toBeCloseTo(0.5);
    expect(advance(LAP, car, 0)).toEqual(car);
  });
});

describe("the start lights", () => {
  it("come on one by one, wait, and go out", () => {
    expect(startLights(0.2)).toEqual({ lit: 0, out: false });
    // One more pair every 0.85 s, the first after half a second.
    expect(startLights(2.5)).toEqual({ lit: 3, out: false });
    expect(startLights(5.5)).toEqual({ lit: 5, out: false });
    expect(startLights(7)).toEqual({ lit: 0, out: true });
  });
});

describe("which scene is on screen", () => {
  const page = (scroll: number, ...heights: number[]) => {
    let top = -scroll;
    return heights.map((h) => ({ top, bottom: (top += h) }));
  };

  it("stands still at the top of a section", () => {
    expect(momentAt(page(0, 1000, 1000), 1000)).toEqual({ from: 0, to: 0, progress: 1, alpha: 1 });
    expect(momentAt(page(1000, 1000, 1000), 1000)).toMatchObject({ from: 1, to: 1, progress: 1 });
  });

  it("is in between while scrolling from one to the next", () => {
    const moment = momentAt(page(500, 1000, 1000), 1000);
    expect(moment).toMatchObject({ from: 0, to: 1 });
    expect(moment.progress).toBeCloseTo(0.44 / 0.78);
  });

  it("fades out behind a plain part of the page and doesn't fly across it", () => {
    const spans = [
      { top: -3000, bottom: -2000 },
      { top: 500, bottom: 1500 },
    ];
    expect(momentAt(spans, 1000)).toMatchObject({ from: 1, to: 1, progress: 1 });
    expect(momentAt([{ top: -3000, bottom: -2000 }], 1000).alpha).toBe(0);
  });

  it("knows the scenes by name", () => {
    expect(isSceneName("plate")).toBe(true);
    expect(isSceneName("wall")).toBe(true);
    expect(isSceneName("car")).toBe(false);
    expect(isSceneName(undefined)).toBe(false);
  });
});

describe("cameras", () => {
  it("put what they look at in the middle", () => {
    const m = multiply(perspective(1.6, 0.1, 600), lookAt([4, -4, 1], [-1, 0, 0.4]));
    const [x, y, w] = [0, 1, 3].map((row) => m[row] * -1 + m[8 + row] * 0.4 + m[12 + row]);
    expect(x / w).toBeCloseTo(0, 5);
    expect(y / w).toBeCloseTo(0, 5);
  });

  it("blend from exactly one view to exactly the next", () => {
    const [a, b] = [viewNamed("drive", false), viewNamed("bare", false)];
    expect(blendViews(a, b, 0)).toBe(a);
    expect(blendViews(a, b, 1)).toBe(b);
    expect(blendViews(a, b, 0.5).target[0]).toBeCloseTo((a.target[0] + b.target[0]) / 2);
  });

  it("step back when there is less room and never go underground", () => {
    for (const name of VIEW_NAMES) {
      const at = (width: number, height: number, narrow: boolean) => {
        const view = viewNamed(name, narrow);
        const { eye, target } = frameView(view, { width, height, narrow, textTop: 0.45, mouse: [1, 1] });
        expect(eye[2], name).toBeGreaterThanOrEqual(0.25);
        return Math.hypot(eye[0] - target[0], eye[1] - target[1]) / Math.hypot(view.eye[0] - view.target[0], view.eye[1] - view.target[1]);
      };
      expect(at(1024, 1000, false), name).toBeGreaterThan(at(1920, 1000, false));
      expect(at(390, 844, true), name).toBeGreaterThan(1);
    }
    expect(HALF_FOV).toBeLessThan(0.5);
  });

  it("keep the lap's labels on screen", () => {
    for (const [width, height] of [
      [390, 844],
      [1024, 768],
      [1440, 860],
      [1920, 1080],
    ]) {
      for (const sample of [70, 537, 553]) {
        const [x, y] = projectSample(sample, { width, height, narrow: width < 900, mouse: [0, 0], runner: null } as unknown as CloudState);
        expect(x).toBeGreaterThan(40);
        expect(x).toBeLessThan(width - 40);
        expect(y).toBeGreaterThan(80);
        expect(y).toBeLessThan(height * 0.7);
      }
    }
  });
});

describe("the road", () => {
  it("runs straight ahead of the car, with a white line each side", () => {
    const lines = roadLines(LAP, 100, 1, 0);
    expect(lines.length % ROAD_STRIDE).toBe(0);
    expect(lines.every(Number.isFinite)).toBe(true);
    // The line right beside the car: 6.4 m to its left.
    const beside = [];
    for (let i = 0; i < lines.length; i += ROAD_STRIDE) if (Math.abs(lines[i] + 1.6) < 3.1 && lines[i + 2] === 0) beside.push(Math.abs(lines[i + 1]));
    expect(beside.some((y) => Math.abs(y - 6.4) < 0.2)).toBe(true);
  });
});

describe("shared controls", () => {
  it("tell listeners about changes only", () => {
    const store = createStore(1);
    let calls = 0;
    const stop = store.subscribe(() => calls++);
    store.set(1);
    store.set(2);
    stop();
    store.set(3);
    expect(calls).toBe(1);
  });

  it("walk around the car until the visitor picks a part", () => {
    stepTour(-1);
    expect(tourPart.get()).toBe(ANATOMY.length - 1);
    stepTour(1);
    expect(tourPart.get()).toBe(0);
    pickPart(4);
    expect([tourPart.get(), tourPlaying.get()]).toEqual([4, false]);
  });
});
