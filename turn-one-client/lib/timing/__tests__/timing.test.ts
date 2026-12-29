import { describe, expect, it } from "vitest";

import { F1DataMapper } from "@/lib/f1DataMapper";

import { clockText, secondsLeft } from "../clock";
import { fit, trackIndex } from "../track";
import { cutoffOf, hasTiming, kindOf, shortName } from "../view";
import recorded from "./sample.json";

// A made-up session in the shape the feed sends.
const sample = recorded as unknown as Parameters<typeof F1DataMapper.mapF1Data>[0];

describe("session", () => {
  it("knows its kind and who goes through", () => {
    expect(kindOf("Qualifying")).toBe("qualifying");
    expect(kindOf("Practice 2")).toBe("practice");
    expect(kindOf("Sprint")).toBe("race");
    expect(cutoffOf("qualifying", "Q1")).toBe(16);
    expect(cutoffOf("qualifying", "Q3")).toBeNull();
    expect(cutoffOf("race", "Q1")).toBeNull();
  });
  it("tells a recorded session from an empty answer", () => {
    expect(hasTiming(F1DataMapper.mapF1Data(sample))).toBe(true);
    expect(hasTiming(F1DataMapper.mapF1Data({}))).toBe(false);
    expect(hasTiming(null)).toBe(false);
  });
  it("shortens a name", () => {
    expect(shortName({ driverName: "D DRIVERA", driverNumber: "1" })).toBe("DRI");
  });
});

describe("clock", () => {
  const at = Date.parse("2025-09-06T14:00:00Z");
  it("counts from the moment the feed gave", () => {
    expect(secondsLeft("00:10:00", "2025-09-06T14:00:00Z", 0, at + 60_000, false)).toBe(540);
  });
  it("counts from arrival only while running", () => {
    expect(secondsLeft("10:00", undefined, at, at + 5_000, true)).toBe(595);
    expect(secondsLeft("10:00", undefined, at, at + 5_000, false)).toBe(600);
  });
  it("never goes under zero and ignores rubbish", () => {
    expect(secondsLeft("0:05", undefined, at, at + 60_000, true)).toBe(0);
    expect(secondsLeft("soon", undefined, at, at, true)).toBe(0);
  });
  it("writes hours only when there are some", () => {
    expect(clockText(702)).toBe("11:42");
    expect(clockText(3723)).toBe("1:02:03");
  });
});

describe("track", () => {
  it("places a car by the sectors it has done", () => {
    const done = [{ status: 2049 }, { status: 2051 }, { status: 2048 }];
    expect(trackIndex([10, 20, 30], 100, done)).toBe(20);
    expect(trackIndex([10, 20], 100, done, done)).toBe(99);
    expect(trackIndex(undefined, 60, undefined)).toBe(0);
  });
  it("turns the circuit the right way up", () => {
    const to = fit([0, 10], [0, 10], 140, 140);
    expect(to(0, 0)).toEqual({ x: 20, y: 120 });
    expect(to(10, 10)).toEqual({ x: 120, y: 20 });
  });
});
