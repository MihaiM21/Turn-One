import { expect, it } from "vitest";

import { carName, sessionKind } from "@/lib/simracing/names";

it("reads a car's name the way people write it", () => {
  expect(carName("ferrari_488_gt3")).toBe("Ferrari 488 GT3");
  expect(carName("bmw_m4_gt4")).toBe("BMW M4 GT4");
  expect(carName("porsche_991ii_gt3_r")).toBe("Porsche 991ii GT3 R");
  expect(carName("Ferrari 296 GT3")).toBe("Ferrari 296 GT3");
  expect([carName(null), carName(" ")]).toEqual(["", ""]);
});

it("names a kind of session", () => {
  expect(sessionKind({ sessionType: "AC_PRACTICE" })).toBe("Practice");
  expect(sessionKind({ sessionKind: "Race", sessionType: "AC_PRACTICE" })).toBe("Race");
  expect(sessionKind({ sessionType: "hot_lap" })).toBe("Hot lap");
  expect(sessionKind({ sessionKind: "Unknown" })).toBe("");
});
