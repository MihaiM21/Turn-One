import { describe, expect, it } from "vitest";

import { layTrack, pairColours, turnPoint, type TrackPoint } from "@/lib/plots/track-lay";

/** Above zero when the points turn left with y up, or right with y down. */
const area = (points: TrackPoint[]) =>
  points.reduce((sum, p, i) => {
    const next = points[(i + 1) % points.length];
    return sum + p.x * next.y - next.x * p.y;
  }, 0);

describe("a circuit in a box", () => {
  const tall = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 12, y: 60 }, { x: 0, y: 100 }];

  it("is never mirrored: a lap that turns left still does on a screen", () => {
    expect(area(tall)).toBeGreaterThan(0);
    for (const [w, h] of [[800, 300], [300, 800], [500, 500]]) expect(area(layTrack(tall, w, h))).toBeLessThan(0);
  });

  it("lies along the longer side and stays inside", () => {
    const laid = layTrack(tall, 800, 300);
    const xs = laid.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(700);
    for (const p of laid) {
      expect(p.x).toBeGreaterThanOrEqual(-0.001);
      expect(p.x).toBeLessThanOrEqual(800.001);
      expect(p.y).toBeGreaterThanOrEqual(-0.001);
      expect(p.y).toBeLessThanOrEqual(300.001);
    }
  });

  it("has nothing to lay out without points", () => {
    expect(layTrack([], 100, 100)).toEqual([]);
  });
});

it("puts the corners of Abu Dhabi, which come turned by 280 degrees, on the lap", () => {
  // Turn 9, 3693 m into the lap, and the nearest point of that lap.
  const { x, y } = turnPoint({ x: 5774.8, y: -4917.8 }, 280);
  expect(Math.hypot(x + 3790, y + 6538)).toBeLessThan(60);
});

it("tells two drivers of one team apart", () => {
  expect(pairColours("#4781D7", "#ED1131")).toEqual(["#4781D7", "#ED1131"]);
  expect(pairColours("#4781D7", "#4781d7")).toEqual(["#4781D7", "#f2efe8"]);
});
