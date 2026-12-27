import { CHECKED_ON, SEASON, type RaceWeekend } from "./calendar";

/** `20270312T113000Z` */
const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");

const escaped = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");

/** A line of a calendar file has 75 bytes at most; the rest goes on after a space. */
function folded(line: string): string {
  const parts: string[] = [];
  let part = "";
  for (const letter of line) {
    if (new TextEncoder().encode(part + letter).length > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = "";
    }
    part += letter;
  }
  return [...parts, part].join("\r\n ");
}

/** The season as a file that phones and calendar apps open, or follow for changes. An entry for each session. */
export function toIcs(weekends: RaceWeekend[], site: string): string {
  const host = new URL(site).host;
  const changed = stamp(new Date(`${CHECKED_ON}T00:00:00Z`));
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Turn One//F1 calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:F1 ${SEASON}`,
    // How often an app that follows the file looks for changes.
    "REFRESH-INTERVAL;VALUE=DURATION:P1D",
    "X-PUBLISHED-TTL:P1D",
    ...weekends.flatMap((w) =>
      w.sessions.flatMap((s) => [
        "BEGIN:VEVENT",
        // The same for ever, so a moved session replaces the old one.
        `UID:${w.raceId}-${s.name.toLowerCase().replace(/ /g, "-")}@${host}`,
        `DTSTAMP:${changed}`,
        `DTSTART:${stamp(s.startTime)}`,
        `DTEND:${stamp(s.endTime)}`,
        `SUMMARY:${escaped(`${w.grandPrix}: ${s.name}`)}`,
        `LOCATION:${escaped(`${w.circuit}, ${w.place}, ${w.country}`)}`,
        `URL:${site}/calendar`,
        ...(w.cancelled ? ["STATUS:CANCELLED"] : []),
        "END:VEVENT",
      ]),
    ),
    "END:VCALENDAR",
  ];
  return `${lines.map(folded).join("\r\n")}\r\n`;
}
