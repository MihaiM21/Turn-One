import { expect, it } from "vitest";

import { sanitizeErrorMessage } from "@/lib/api-error-message";
import { withoutDropouts } from "@/lib/plots/dropouts";

const at = (temps: number[]) => temps.map((track, i) => ({ minute: i, track }));

it("leaves out a sensor that fell silent, not a cold track", () => {
  const warm = [...Array(19).fill(28), 0, 27];
  expect(withoutDropouts(at(warm), "track").map((r) => r.track)).toEqual([...Array(19).fill(28), null, 27]);
  const cold = [3, 2, 1, 0, 1, ...Array(16).fill(2)];
  expect(withoutDropouts(at(cold), "track").map((r) => r.track)).toEqual(cold);
  expect(withoutDropouts(at([0, 0, 0]), "track").map((r) => r.track)).toEqual([0, 0, 0]);
});

it("doesn't show one server's words about another", () => {
  expect(sanitizeErrorMessage("429 Client Error: Too Many Requests for url: https://api.example.com/f1/2026", 500)).toMatch(/^Too many requests/);
  expect(sanitizeErrorMessage("No laps for this driver.", 404)).toBe("No laps for this driver.");
});
