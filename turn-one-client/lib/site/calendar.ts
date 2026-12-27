import { CALENDAR, CHECKED_ON, nextSession, SEASON, sessionState, timeLeft } from "@/lib/f1/calendar";

const races = CALENDAR.filter((w) => w.round !== null);
const sprints = races.filter((w) => w.hasSprint).length;

export const CALENDAR_PAGE = {
  meta: {
    title: `F1 ${SEASON} Calendar: Dates, Start Times and Countdown`,
    description: `Every Formula 1 session of ${SEASON} in your own time: ${races.length} races, ${sprints} sprints, testing, and how long is left until the next one. Add it to your calendar.`,
  },
  title: `F1 ${SEASON}`,
  text: `${races.length} races, ${sprints} of them with a sprint. All times are in your own time zone, with the circuit’s beside them.`,
  file: "Add to your calendar",
  fileText: "A file with every session. Follow its address in your calendar app and changes come by themselves.",
  list: "Every weekend",
  source: `Dates and times as published by Formula 1, read on ${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(CHECKED_ON))}. They can still change. We are not connected to Formula 1.`,
};

/** What the board says: whole days until the next session, `NOW` while one is on. */
export function boardText(now: Date): string {
  const next = nextSession(CALENDAR, now);
  if (!next) return String(SEASON);
  return sessionState(next.session, now) === "live" ? "NOW" : String(timeLeft(next.session.startTime, now).days);
}
