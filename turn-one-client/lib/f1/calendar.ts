/** What runs when in Formula 1. The dates are in `season-2027.ts`; everything that shows them reads them from here. */

export { CHECKED_ON, SEASON, SEASON_2027 as CALENDAR } from "./season-2027";

export interface Session {
  name: string;
  startTime: Date;
  endTime: Date;
}

export interface Weekend {
  raceId?: string;
  grandPrix: string;
  circuit: string;
  country: string;
  cancelled?: boolean;
  sessions: Session[];
}

export type SessionName =
  | `Day ${1 | 2 | 3 | 4}`
  | `Practice ${1 | 2 | 3}`
  | "Sprint Qualifying"
  | "Sprint"
  | "Qualifying"
  | "Race";

export interface RaceWeekend extends Weekend {
  /** `2027-R1`: predictions are kept under it. */
  raceId: string;
  /** Null for the test before the season. */
  round: number | null;
  /** The town, for people who don't know the circuit by its name. */
  place: string;
  /** Where the circuit's clock is. */
  timeZone: string;
  hasSprint: boolean;
}

export type SessionState = "done" | "live" | "ahead";

export const sessionState = (session: Session, now: Date): SessionState => (now > session.endTime ? "done" : now >= session.startTime ? "live" : "ahead");

/** The session that runs now, or else the next one to start. */
export function nextSession<W extends Weekend>(weekends: W[], now: Date): { weekend: W; session: Session } | null {
  const open = weekends.filter((w) => !w.cancelled);
  for (const state of ["live", "ahead"] as const) {
    for (const weekend of open) {
      const session = weekend.sessions.find((s) => sessionState(s, now) === state);
      if (session) return { weekend, session };
    }
  }
  return null;
}

export interface RaceToPredict {
  raceId: string;
  name: string;
  circuit: string;
  country: string;
  start: Date;
}

/** The next five races that haven't started. */
export function racesAhead(weekends: (Weekend & { raceId: string })[], now: Date): RaceToPredict[] {
  return weekends
    .flatMap((w) => {
      const race = w.sessions.find((s) => s.name === "Race");
      return race && !w.cancelled && race.startTime > now ? [{ raceId: w.raceId, name: w.grandPrix, circuit: w.circuit, country: w.country, start: race.startTime }] : [];
    })
    .slice(0, 5);
}

/** The whole weekend: over after its last session, on from its first. */
export function weekendState({ sessions }: Weekend, now: Date): SessionState {
  return now > sessions[sessions.length - 1].endTime ? "done" : now >= sessions[0].startTime ? "live" : "ahead";
}

/** What is left until a moment, none of it below zero. */
export function timeLeft(to: Date, now: Date) {
  const total = Math.max(0, Math.floor((to.getTime() - now.getTime()) / 1000));
  return { days: Math.floor(total / 86400), hours: Math.floor((total % 86400) / 3600), minutes: Math.floor((total % 3600) / 60), seconds: total % 60 };
}

export const twoDigits = (n: number) => String(n).padStart(2, "0");

/** `2 d 04 h 12 min 09 s` */
export function countdown(to: Date, now: Date): string {
  const { days, hours, minutes, seconds } = timeLeft(to, now);
  return `${days ? `${days} d ` : ""}${twoDigits(hours)} h ${twoDigits(minutes)} min ${twoDigits(seconds)} s`;
}

/** As exact as is useful from here: `76 days`, `1 day 4 h`, `5 h 12 min`, `12 min`. */
export function roughlyLeft(to: Date, now: Date): string {
  const { days, hours, minutes } = timeLeft(to, now);
  if (days > 1) return `${days} days`;
  if (days) return `1 day ${hours} h`;
  return hours ? `${hours} h ${minutes} min` : `${minutes} min`;
}

const formats = new Map<string, Intl.DateTimeFormat>();
function formatOf(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  const known = formats.get(key) ?? new Intl.DateTimeFormat("en-GB", options);
  formats.set(key, known);
  return known;
}
/** en-GB writes "Sept"; the other months have three letters. */
const say = (date: Date, options: Intl.DateTimeFormatOptions) => formatOf(options).format(date).replace("Sept", "Sep");

/** `Fri 12 Mar, 14:30`, in a time zone or else in the reader's own. */
export function whenIs(date: Date, timeZone?: string): string {
  return `${say(date, { weekday: "short", timeZone })} ${say(date, { day: "numeric", month: "short", timeZone })}, ${say(date, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone })}`;
}

/** The circuit's clock beside yours: `14:30`, or `Sat 20:00` when it is another day there. */
export function atTrack(date: Date, timeZone: string, yours?: string): string {
  const [there, here] = [timeZone, yours].map((zone) => say(date, { weekday: "short", timeZone: zone }));
  const time = say(date, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone });
  return there === here ? time : `${there} ${time}`;
}

/** `12–14 Mar`, `30 Apr – 2 May`: the days at the circuit. */
export function weekendDates({ sessions, timeZone }: RaceWeekend): string {
  const [first, last] = [sessions[0].startTime, sessions[sessions.length - 1].startTime];
  const [from, to] = [first, last].map((d) => say(d, { month: "short", timeZone }));
  const day = (d: Date) => say(d, { day: "numeric", timeZone });
  return from === to ? `${day(first)}–${day(last)} ${to}` : `${day(first)} ${from} – ${day(last)} ${to}`;
}
