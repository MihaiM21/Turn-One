import type { Metadata } from "next";

import { NextUp, SeasonList } from "@/components/f1-calendar/public-list";
import { Scene } from "@/components/rig/scene";
import { JsonLd } from "@/components/seo/json-ld";
import { Plain } from "@/components/site-v2/page-parts";
import { Display, GoLink, Lead, SMALL } from "@/components/site-v2/ui";
import { CALENDAR, SEASON } from "@/lib/f1/calendar";
import { generateSEO } from "@/lib/seo";
import { boardText, CALENDAR_PAGE } from "@/lib/site/calendar";
import { socialImage } from "@/lib/site/social";

// The board counts days, so the page is made again every hour.
export const revalidate = 3600;

export const metadata: Metadata = generateSEO({ ...CALENDAR_PAGE.meta, url: "/calendar", image: socialImage("/f1") });

const structuredData = CALENDAR.filter((w) => w.round !== null).map((w) => ({
  "@context": "https://schema.org",
  "@type": "SportsEvent",
  name: `${w.grandPrix} ${SEASON}`,
  sport: "Formula 1",
  startDate: w.sessions[0].startTime.toISOString(),
  endDate: w.sessions[w.sessions.length - 1].endTime.toISOString(),
  eventStatus: `https://schema.org/${w.cancelled ? "EventCancelled" : "EventScheduled"}`,
  location: { "@type": "Place", name: w.circuit, address: `${w.place}, ${w.country}` },
}));

export default function Page() {
  return (
    <main>
      <JsonLd data={structuredData} />
      <Scene first show="price" text={boardText(new Date())} hasPicture={false}>
        <Display as="h1" size="hero">
          {CALENDAR_PAGE.title}
        </Display>
        <Lead className="mb-6 mt-3">{CALENDAR_PAGE.text}</Lead>
        <NextUp />
        <div className="mt-7 flex flex-wrap gap-2.5">
          <GoLink href="/f1-calendar.ics" prefetch={false} download>
            {CALENDAR_PAGE.file}
          </GoLink>
          <GoLink tone="quiet" href="/news">
            The last session
          </GoLink>
        </div>
      </Scene>
      <Plain>
        <Display size="section">{CALENDAR_PAGE.list}</Display>
        <div className="mt-8">
          <SeasonList />
        </div>
        <p className={`${SMALL} mt-6 max-w-[70ch] text-pretty`}>{CALENDAR_PAGE.fileText}</p>
        <p className={`${SMALL} mt-2 max-w-[70ch] text-pretty`}>{CALENDAR_PAGE.source}</p>
      </Plain>
    </main>
  );
}
