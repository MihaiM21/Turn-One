import { expect, it } from "vitest";

import { fromSession, fromTrack, isSameDrive, isWholeLap, nameReference, rankReferences, type Candidate } from "@/lib/live/reference";
import type { SimLap } from "@/lib/simracing/api";
import type { TrackLapListItemDto } from "@/lib/simracing/protocol";

const c = (lapId: string, timeMs: number, more: Partial<Candidate> = {}): Candidate => ({ lapId, number: 1, timeMs, isValid: true, isSameCar: true, ...more });

it("measures against your quickest valid lap in the same car", () => {
  const laps = [c("slow", 126_000), c("best", 125_000), c("cut", 124_000, { isValid: false }), c("other car", 110_000, { isSameCar: false })];
  expect(rankReferences(laps).map((l) => l.lapId)).toEqual(["best", "slow", "cut", "other car"]);
  expect(rankReferences([])).toEqual([]);
});

it("leaves out laps that were never tries, or have nothing recorded", () => {
  const lap = (more: Partial<SimLap>) => ({ id: "x", lapNumber: 2, lapTimeMs: 125_000, isValid: true, ...more }) as SimLap;
  expect(fromSession([lap({}), lap({ kind: "OutLap" }), lap({ lapTimeMs: null }), lap({ hasTelemetry: false })])).toHaveLength(1);
  const track = (more: Partial<TrackLapListItemDto>) => ({ lapId: "y", lapNumber: 1, car: "A", lapTimeMs: 1, isValid: true, kind: "Flying", hasTelemetry: true, isMine: true, ...more }) as TrackLapListItemDto;
  expect(fromTrack([track({}), track({ isMine: false }), track({ car: "B" })], "A").map((x) => x.isSameCar)).toEqual([true, false]);
});

it("wants a lap that was seen all the way round", () => {
  expect([isWholeLap(5842, 5842), isWholeLap(5750, 5842), isWholeLap(260, 5842), isWholeLap(11_155, 5842)]).toEqual([true, true, false, false]);
  expect([isWholeLap(5842, 0), isWholeLap(260, null)]).toEqual([true, false]);
});

it("says what it is", () => {
  expect(nameReference(c("a", 1), "2:05.612")).toBe("your best, 2:05.612");
  expect(nameReference(c("a", 1, { isValid: false }), "2:05.612")).toBe("your quickest lap, 2:05.612");
  expect(nameReference(c("a", 1, { isSameCar: false }), "2:05.612")).toBe("your best in another car, 2:05.612");
});

it("knows a track and a car by name, however they were written", () => {
  const drive = { source: "Acc" as const, track: "Paul_Ricard", carModel: "ferrari_488_gt3" };
  expect(isSameDrive(drive, { source: "Acc", track: "Paul Ricard", carModel: "Ferrari 488 GT3" })).toBe(true);
  expect(isSameDrive(drive, { ...drive, source: "IRacing" })).toBe(false);
  expect(isSameDrive(drive, { ...drive, carModel: "bmw_m4_gt3" })).toBe(false);
});
