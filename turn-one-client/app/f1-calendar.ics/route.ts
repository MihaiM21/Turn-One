import { CALENDAR } from "@/lib/f1/calendar";
import { toIcs } from "@/lib/f1/ics";

export const dynamic = "force-static";

/** The address stays the same every season: calendars that follow it get the next one by themselves. */
export function GET() {
  return new Response(toIcs(CALENDAR, process.env.NEXT_PUBLIC_SITE_URL || "https://turnonehub.com"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="f1-calendar.ics"', "Cache-Control": "public, max-age=3600" },
  });
}
