import Link from "next/link";

import { PendingLink } from "@/components/f1/pending-link";
import { Scene } from "@/components/rig/scene";
import { Plain } from "@/components/site-v2/page-parts";
import { Display, GoLink, Lead } from "@/components/site-v2/ui";
import { finalSessions, type SeasonCatalog, type SeasonEvent } from "@/lib/f1/catalog";
import { driverName } from "@/lib/f1/driver-names";
import { shortName } from "@/lib/f1/pages";
import { eventPath, sessionPath, yearPath } from "@/lib/f1/session-manifest";
import { ARCHIVE, EXPLORE_LINK, seasonText, seasonTitle } from "@/lib/site/archive";
import { cn } from "@/lib/utils";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Every season on one page, newest first. The older ones are folded, but their links are there. */
export function ArchivePage({ seasons }: { seasons: SeasonCatalog[] }) {
  const [newest] = seasons;
  return (
    <>
      <Scene first show="year" text={newest ? String(newest.year) : "F1"} hasPicture={false}>
        <Display as="h1" size="hero">
          {ARCHIVE.title}
        </Display>
        <Lead className="mt-4 stage:mt-5">{ARCHIVE.text}</Lead>
        <Years years={seasons.map((s) => s.year)} />
        <p className="mt-5 text-base text-[#cfcfcf]">
          {EXPLORE_LINK.text}{" "}
          <Link href="/explore" className="text-bone underline underline-offset-4 hover:text-white">
            {EXPLORE_LINK.link}
          </Link>
        </p>
      </Scene>
      <Plain>
          {seasons.map((season, i) => (
            <details key={season.year} open={i === 0} className={cn("group", i > 0 && "mt-16")}>
              <summary className="flex cursor-pointer list-none items-baseline justify-between gap-5 [&::-webkit-details-marker]:hidden">
                <Display size="section">{seasonTitle(season.year, season.events.length)}</Display>
                <span aria-hidden="true" className="font-display text-4xl text-lost">
                  <span className="group-open:hidden">+</span>
                  <span className="hidden group-open:inline">−</span>
                </span>
              </summary>
              <Races year={season.year} events={season.events} />
            </details>
          ))}
      </Plain>
    </>
  );
}

/** One season. */
export function SeasonPage({ year, events, years }: { year: number; events: SeasonEvent[]; years: number[] }) {
  return (
    <>
      <Scene first show="year" text={String(year)} hasPicture={false}>
        <Display as="h1" size="hero">
          {year} season
        </Display>
        <Lead className="mt-4 stage:mt-5">{seasonText(events.length)}</Lead>
        <Years years={years} current={year} />
      </Scene>
      <Plain>
        <h2 className="sr-only">Races</h2>
        <Races year={year} events={events} withPole />
      </Plain>
    </>
  );
}

function Years({ years, current }: { years: number[]; current?: number }) {
  return (
    <nav aria-label="Seasons" className="mt-5 flex flex-wrap gap-2.5 stage:mt-7">
      {current ? (
        <GoLink tone="quiet" href="/f1">
          All seasons
        </GoLink>
      ) : null}
      {years
        .filter((year) => year !== current)
        .map((year) => (
          <GoLink key={year} tone="quiet" href={yearPath(year)}>
            {String(year)}
          </GoLink>
        ))}
    </nav>
  );
}

function Races({ year, events, withPole = false }: { year: number; events: SeasonEvent[]; withPole?: boolean }) {
  return (
    <ol className="mt-8 grid gap-x-9 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((entry) => {
        const { event } = entry;
        const sessions = finalSessions(entry);
        const last = sessions.at(-1)?.end;
        const pole = withPole ? sessions.find((s) => s.slug === "qualifying")?.results?.[0] : undefined;
        return (
          <li key={event.key} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] content-start items-baseline gap-x-2.5 border-t border-[#2e2e2e] pb-4 pt-3.5">
            <span className="font-display text-base text-[#8f8f8f]">{event.round}</span>
            <h3 className="font-display text-[1.75rem] leading-none tracking-normal text-bone">
              <PendingLink href={eventPath(year, event.slug)} className="transition-colors hover:text-lost">
                {shortName(event.name)}
              </PendingLink>
            </h3>
            <span className="text-[15px] text-[#a0a0a0]">{last ? DAY.format(new Date(`${last.slice(0, 10)}T12:00:00Z`)) : null}</span>
            {pole ? (
              <p className="col-start-2 col-end-4 mt-1 text-[15px] text-[#cfcfcf]">
                Fastest in qualifying: {driverName(pole.Driver)}, {pole.LapTime}
              </p>
            ) : null}
            {/* The gap between links is the room each one keeps for its spinner. */}
            <p className="col-start-2 col-end-4 mt-1 flex flex-wrap text-[15px]">
              {sessions.map((s) => (
                <PendingLink
                  key={s.slug}
                  href={sessionPath(year, event.slug, s.slug)}
                  aria-label={`${event.name} ${year}, ${s.name}`}
                  className="inline-flex min-h-7 items-center text-bone underline decoration-[#5a5a5a] underline-offset-4 transition-colors hover:text-white hover:decoration-current"
                >
                  {s.name}
                </PendingLink>
              ))}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
