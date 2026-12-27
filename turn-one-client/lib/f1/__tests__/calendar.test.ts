import { describe, expect, it } from "vitest";

import { atTrack, CALENDAR, countdown, nextSession, racesAhead, roughlyLeft, SEASON, weekendDates, weekendState, whenIs, type RaceWeekend } from "@/lib/f1/calendar";
import { toIcs } from "@/lib/f1/ics";
import { raceCode } from "@/lib/f1/race-codes";

/** What formula1.com published on 9 December 2026: race day, then sprint, qualifying and race in the circuit's own time. */
const PUBLISHED = `Bahrain 14 Mar 15:00 19:00 18:00
Saudi Arabian 21 Mar - 20:00 21:00
Australian 4 Apr 12:00 16:00 15:00
Japanese 11 Apr 11:00 15:00 15:00
Chinese 18 Apr - 16:00 15:00
Miami 2 May - 16:00 16:00
Canadian 23 May 12:00 16:00 15:00
Monaco 6 Jun 12:00 16:00 15:00
Portuguese 20 Jun - 16:00 15:00
British 4 Jul 12:00 16:00 15:00
Austrian 11 Jul - 16:00 15:00
Belgian 25 Jul - 16:00 15:00
Hungarian 1 Aug - 16:00 15:00
Italian 5 Sep 12:00 16:00 15:00
Spanish 12 Sep - 16:00 15:00
Azerbaijan 26 Sep - 16:00 15:00
Turkish 3 Oct - 16:00 15:00
Singapore 10 Oct - 21:00 20:00
United States 24 Oct - 16:00 15:00
Mexico City 31 Oct - 15:00 14:00
São Paulo 7 Nov 11:00 15:00 14:00
Las Vegas 20 Nov - 20:00 20:00
Qatar 5 Dec 17:00 21:00 19:00
Abu Dhabi 12 Dec 14:00 18:00 17:00`.split("\n");

const races = CALENDAR.filter((w) => w.round !== null);
const session = (w: RaceWeekend, name: string) => w.sessions.find((s) => s.name === name);

describe("the 2027 season", () => {
  it.each(PUBLISHED.map((line, i) => [line, races[i]] as const))("has the published times: %s", (line, w) => {
    const [, name, day, sprint, qualifying, race] = /^(.+) (\d+ \w{3}) (\S+) (\S+) (\S+)$/.exec(line)!;
    const at = (s: string) => {
      const found = session(w, s);
      return found ? whenIs(found.startTime, w.timeZone) : "-";
    };
    expect(w.grandPrix).toBe(`${name} Grand Prix`);
    expect(at("Race")).toContain(` ${day}, ${race}`);
    expect(at("Qualifying")).toContain(`, ${qualifying}`);
    expect(at("Sprint").split(", ").at(-1)).toBe(sprint);
  });

  it("is 24 races in order, 10 with a sprint, after a test", () => {
    expect(races.map((w) => w.round)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(races.filter((w) => w.hasSprint)).toHaveLength(10);
    expect(new Set(CALENDAR.map((w) => w.raceId)).size).toBe(25);
    expect(CALENDAR[0]).toMatchObject({ round: null, grandPrix: "Pre-season testing" });
    const starts = CALENDAR.flatMap((w) => w.sessions.map((s) => s.startTime.getTime()));
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    for (const w of CALENDAR) {
      expect(w.sessions[0].startTime.getUTCFullYear()).toBe(SEASON);
      for (const [i, s] of w.sessions.entries()) if (i) expect(s.startTime.getTime(), `${w.grandPrix} ${s.name}`).toBeGreaterThanOrEqual(w.sessions[i - 1].endTime.getTime());
    }
  });

  it("knows a short name for every race", () => {
    expect(new Set(races.map((w) => raceCode(w.grandPrix))).size).toBe(24);
    expect(raceCode("Turkish Grand Prix")).toBe("TUR");
  });

  it("writes the days at the circuit", () => {
    const of = (name: string) => weekendDates(races.find((w) => w.grandPrix.startsWith(name))!);
    expect([of("Bahrain"), of("Miami"), of("Hungarian"), of("Italian")]).toEqual(["12–14 Mar", "30 Apr – 2 May", "30 Jul – 1 Aug", "3–5 Sep"]);
    // Saturday night in Las Vegas is Sunday in UTC.
    expect(of("Las Vegas")).toBe("18–20 Nov");
    expect(weekendDates(CALENDAR[0])).toBe("24–27 Feb");
  });
});

describe("what comes next", () => {
  it("starts with the test, then goes session by session", () => {
    const winter = nextSession(CALENDAR, new Date("2026-12-27T12:00:00Z"))!;
    expect([winter.weekend.grandPrix, winter.session.name]).toEqual(["Pre-season testing", "Day 1"]);
    const after = nextSession(CALENDAR, new Date("2027-03-12T12:30:01Z"))!;
    expect([after.weekend.raceId, after.session.name]).toEqual(["2027-R1", "Sprint Qualifying"]);
    expect(nextSession(CALENDAR, new Date("2027-12-13T00:00:00Z"))).toBeNull();
  });

  it("offers races to predict, never the test", () => {
    expect(racesAhead(CALENDAR, new Date("2026-12-27T12:00:00Z")).map((r) => r.raceId)).toEqual(["2027-R1", "2027-R2", "2027-R3", "2027-R4", "2027-R5"]);
  });

  it("says how long is left, as exactly as it is useful", () => {
    const race = new Date("2027-03-14T15:00:00Z");
    const from = (iso: string) => roughlyLeft(race, new Date(iso));
    expect([from("2026-12-27T12:00:00Z"), from("2027-03-13T11:00:00Z"), from("2027-03-14T09:48:00Z"), from("2027-03-14T14:48:30Z"), from("2027-03-15T00:00:00Z")]).toEqual(["77 days", "1 day 4 h", "5 h 12 min", "11 min", "0 min"]);
    expect(countdown(race, new Date("2027-03-14T14:59:51Z"))).toBe("00 h 00 min 09 s");
  });

  it("names the day at the track when it is another one", () => {
    const [bahrain, vegas] = [races[0], races[21]].map((w) => session(w, "Race")!.startTime);
    expect(atTrack(bahrain, "Asia/Bahrain", "Europe/Bucharest")).toBe("18:00");
    expect(atTrack(vegas, "America/Los_Angeles", "Europe/Bucharest")).toBe("Sat 20:00");
    expect(whenIs(vegas, "Europe/Bucharest")).toBe("Sun 21 Nov, 06:00");
  });

  it("knows a weekend that is on", () => {
    const at = (iso: string) => weekendState(races[0], new Date(iso));
    expect([at("2027-03-12T11:00:00Z"), at("2027-03-13T08:00:00Z"), at("2027-03-14T17:00:01Z")]).toEqual(["ahead", "live", "done"]);
  });
});

describe("the calendar file", () => {
  const file = toIcs(CALENDAR, "https://example.com");
  const lines = file.split("\r\n");

  it("has every session once, whole", () => {
    expect(lines.filter((l) => l === "BEGIN:VEVENT")).toHaveLength(CALENDAR.flatMap((w) => w.sessions).length);
    const ids = lines.filter((l) => l.startsWith("UID:"));
    expect(new Set(ids).size).toBe(ids.length);
    expect(file).toContain("UID:2027-R1-race@example.com\r\n");
    expect(file).toContain("DTSTART:20270314T150000Z\r\nDTEND:20270314T170000Z\r\nSUMMARY:Bahrain Grand Prix: Race\r\n");
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("keeps lines short and commas safe, as calendar apps want", () => {
    for (const line of lines) expect(new TextEncoder().encode(line).length, line).toBeLessThanOrEqual(75);
    const whole = file.replace(/\r\n /g, "");
    expect(whole).toContain("LOCATION:Autódromo Hermanos Rodríguez\\, Mexico City\\, Mexico");
    expect(whole).toContain("SUMMARY:São Paulo Grand Prix: Sprint Qualifying");
  });
});
