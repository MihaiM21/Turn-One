import { afterEach, describe, expect, it, vi } from "vitest";

import { channelsIn } from "@/lib/lap/channels";
import { adviseCorner, cornerInShort, describeCorner, type Corner } from "@/lib/lap/corners";
import { LAP } from "@/lib/lap/sample";
import { chooseUnits, chosenUnits, DEFAULT_UNITS, inUnit, parseUnits, UNITS, withUnit } from "@/lib/units";

const { mph } = UNITS.speed;

describe("units", () => {
  it("write what was recorded in another unit", () => {
    expect(withUnit(mph, 100)).toBe("62 mph");
    expect(withUnit(UNITS.temperature.f, 85)).toBe("185 °F");
    expect(withUnit(UNITS.pressure.bar, 27.5)).toBe("1.90 bar");
    expect(inUnit(UNITS.pressure.psi, 27.46)).toBe("27.5");
  });

  it.each(["", "null", "[]x", '"mph"'])("take %j as no choice", (saved) => expect(parseUnits(saved)).toBeNull());

  it("keep the good part of a choice that is partly unknown", () => {
    expect(parseUnits('{"speed":"mph","temperature":"kelvin","pressure":"toString"}')).toEqual({ ...DEFAULT_UNITS, speed: "mph" });
  });
});

describe("the choice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is the same object until it changes", () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    expect(chosenUnits()).toBe(DEFAULT_UNITS);
    chooseUnits({ ...DEFAULT_UNITS, speed: "mph" });
    expect(chosenUnits().speed).toBe("mph");
    expect(chosenUnits()).toBe(chosenUnits());
  });
});

describe("a lap in mph", () => {
  const corner = { minSpeed: 100, refMinSpeed: 110, lossS: 0.4, lossInS: 0.3, lossOutS: 0.1, brakesBeforeM: null } as Corner;

  it("says the same thing in words", () => {
    expect(describeCorner(corner, "your best lap", mph)).toBe("Slowed to 62 mph. Your best lap kept 68.");
    expect(cornerInShort(corner, "your best lap", mph)).toBe("62 mph, best lap 68");
    expect(adviseCorner(corner, mph)).toContain("aim for 68 mph there");
  });

  it("doesn't contradict itself about the difference", () => {
    expect(describeCorner({ ...corner, minSpeed: 118 }, "your best lap", mph)).toBe("Kept 73 mph, 5 more than your best lap.");
  });

  it("puts its rules at round figures, where those speeds are", () => {
    const speed = channelsIn(mph).find((c) => c.id === "speed")!;
    expect(speed.unit).toBe("mph");
    const { low, high, rules } = speed.scale(LAP);
    expect(rules.length).toBeGreaterThan(0);
    for (const { at, label } of rules) {
      expect(Number(label) % 10).toBe(0);
      expect(mph.of(at)).toBeCloseTo(Number(label), 5);
      expect(at).toBeGreaterThan(low);
      expect(at).toBeLessThan(high);
    }
  });
});
