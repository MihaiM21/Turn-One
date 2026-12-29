import { describe, expect, it } from "vitest";

import { eventOptions, sessionOptions } from "../explore";

const NOW = Date.parse("2026-12-23T12:00:00Z");

describe("eventOptions", () => {
  it("leaves out the Grands Prix still to come", () => {
    const events = [
      { name: "A Grand Prix", start_date: "2026-03-01" },
      { name: "B Grand Prix", start_date: "2027-03-01" },
    ];
    expect(eventOptions(events, NOW).map((o) => o.label)).toEqual(["A Grand Prix"]);
  });

  it("keeps them all when none has a date", () => {
    expect(eventOptions([{ name: "A" }, { name: "B" }], NOW)).toHaveLength(2);
  });

  it("tells two of the same name apart by the official name", () => {
    const events = [
      { name: "A", official_name: "A one" },
      { name: "A", official_name: "A two" },
    ];
    expect(eventOptions(events, NOW).map((o) => o.label)).toEqual(["A one", "A two"]);
  });
});

describe("sessionOptions", () => {
  const session = (name: string, end_date?: string) => ({ name, type: name, number: null, end_date });

  it("leaves out the sessions still to come", () => {
    const sessions = [session("Qualifying", "2026-03-01"), session("Race", "2027-03-01")];
    expect(sessionOptions(sessions, NOW)).toEqual([{ value: "Q", label: "Qualifying" }]);
  });

  it("offers all of them when none is over yet", () => {
    expect(sessionOptions([session("Race", "2027-03-01")], NOW)).toHaveLength(1);
  });
});
