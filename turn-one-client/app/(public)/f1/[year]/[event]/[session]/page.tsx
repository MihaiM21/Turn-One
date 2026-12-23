import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { JsonLd } from "@/components/seo/json-ld"
import { SessionPage as SessionView } from "@/components/site-v2/pages/session"
import { UpstreamUnavailableError, eventRef } from "@/lib/f1/catalog"
import { ttlSeconds } from "@/lib/f1/cache-policy"
import { formatSessionDate, loadSeason, resolveEvent, shortName } from "@/lib/f1/pages"
import { dataOrNull } from "@/lib/f1/outcome"
import { eventPath, findSession, sessionPath, yearPath } from "@/lib/f1/session-manifest"
import { buildSessionSummaryFacts, resultsCaption, resultsHeading, summaryToDescription, summaryToSentences } from "@/lib/f1/session-summary"
import { buildGeneratorPrefillUrl } from "@/lib/plots/plot-share"
import { fetchThrottleAverages, fetchTopSpeeds } from "@/lib/plots/server-fetch"
import type { PlotFetchContext } from "@/lib/plots/types"
import { generateBreadcrumbSchema, generateResultsListSchema, generateSEO, generateSportsEventSchema } from "@/lib/seo"

// Rendered on the first request, then served from ISR. Nothing is prerendered
// at build, so a build never depends on (or bakes in the state of) the F1 API.
export const revalidate = 3600
export const dynamicParams = true
export function generateStaticParams() {
  return []
}

interface SessionPageProps {
  params: Promise<{ year: string; event: string; session: string }>
}

/**
 * Everything the page needs, or a 404. A session only exists here when the
 * catalog says it is `final` (results present, not a copy of another event's).
 * If the F1 API is merely unavailable this throws instead — ISR then keeps the
 * last good page rather than caching a 404 for the failure.
 */
const load = cache(async (yearParam: string, eventParam: string, sessionParam: string) => {
  const sessionDef = findSession(sessionParam)
  if (!sessionDef) notFound()

  const cat = await loadSeason(yearParam)
  const entry = resolveEvent(cat, eventParam, (slug) => sessionPath(yearParam, slug, sessionParam))
  const session = entry.sessions.find((s) => s.slug === sessionParam)
  if (!session) notFound()
  if (session.status === "error") throw new UpstreamUnavailableError(`${entry.event.name} ${session.name}`, "results probe failed")
  if (session.status !== "final" || !session.results) notFound()

  const ref = eventRef(entry.event)
  const ttl = { ttl: ttlSeconds(session.end) }
  const [topSpeedsOutcome, throttleOutcome] = await Promise.all([
    fetchTopSpeeds(ref, session.code, ttl),
    fetchThrottleAverages(ref, session.code, ttl),
  ])
  return {
    entry,
    session,
    results: session.results,
    topSpeeds: dataOrNull(topSpeedsOutcome, "top speeds") ?? [],
    throttle: dataOrNull(throttleOutcome, "throttle") ?? [],
  }
})

export async function generateMetadata({ params }: SessionPageProps): Promise<Metadata> {
  const { year, event, session: sessionParam } = await params
  const { entry, session, results, topSpeeds } = await load(year, event, sessionParam)
  const ev = entry.event
  const url = sessionPath(year, ev.slug, session.slug)
  const label = `${ev.name} ${year} ${session.name}`
  return generateSEO({
    title: `${shortName(ev.name)} ${year} ${session.name} Results & Telemetry`,
    description: summaryToDescription(buildSessionSummaryFacts(results, topSpeeds), label),
    url,
    image: `/f1/og/${year}/${ev.slug}/${session.slug}`,
    imageType: "image/png",
    keywords: [ev.name, `${ev.name} ${session.name}`, `${shortName(ev.name)} ${year} ${session.name.toLowerCase()} results`, "F1 telemetry", ev.location],
  })
}

export default async function SessionPage({ params }: SessionPageProps) {
  const { year, event: eventParam, session: sessionParam } = await params
  const { entry, session, results, topSpeeds, throttle } = await load(year, eventParam, sessionParam)
  const ev = entry.event
  const label = `${ev.name} ${year} ${session.name}`
  const url = sessionPath(year, ev.slug, session.slug)

  const facts = buildSessionSummaryFacts(results, topSpeeds)
  const sentences = summaryToSentences(facts, label)

  const ctx: PlotFetchContext = {
    year: ev.year,
    eventName: ev.apiName,
    sessionName: session.name,
    sessionCode: session.code,
    allDrivers: [],
    options: {},
    token: "",
  }

  const yearEvents = (await loadSeason(year)).events
  const idx = yearEvents.findIndex((e) => e.event.key === ev.key)
  const hasSession = (e: (typeof yearEvents)[number] | undefined) => e?.sessions.find((s) => s.slug === session.slug)?.status === "final"
  const prevEvent = yearEvents.slice(0, idx).reverse().find(hasSession)
  const nextEvent = yearEvents.slice(idx + 1).find(hasSession)
  const siblings = entry.sessions.filter((s) => s.slug !== session.slug && s.status === "final")

  const crumbs = [
    { name: "F1 Sessions", href: "/f1" },
    { name: `${year} Season`, href: yearPath(year) },
    { name: ev.name, href: eventPath(year, ev.slug) },
    { name: session.name, href: url },
  ]
  const date = formatSessionDate(session.start)
  const heading = resultsHeading(session.code)

  const related = [
    ...siblings.map((s) => ({ href: sessionPath(year, ev.slug, s.slug), text: `${ev.name} ${year} ${s.name}`, isSibling: true })),
    ...(prevEvent ? [{ href: sessionPath(year, prevEvent.event.slug, session.slug), text: `← ${prevEvent.event.name} ${session.name}` }] : []),
    ...(nextEvent ? [{ href: sessionPath(year, nextEvent.event.slug, session.slug), text: `${nextEvent.event.name} ${session.name} →` }] : []),
    { href: eventPath(year, ev.slug), text: `All ${ev.name} sessions` },
    { href: yearPath(year), text: `${year} season` },
  ]

  return (
    <>
      <JsonLd
        data={[
          generateSportsEventSchema({
            name: label,
            url,
            eventName: ev.name,
            eventUrl: eventPath(year, ev.slug),
            year: ev.year,
            startDate: session.start,
            endDate: session.end,
            locality: ev.location,
            country: ev.country,
            description: `${label}: lap-time classification, top speeds and throttle telemetry on Turn One.`,
            image: `/f1/og/${year}/${ev.slug}/${session.slug}`,
          }),
          generateBreadcrumbSchema([{ name: "Turn One", url: "/" }, ...crumbs.map((c) => ({ name: c.name, url: c.href }))]),
          generateResultsListSchema({
            name: `${label} — ${heading}`,
            items: results.map((r) => ({ name: r.Driver, team: r.Team, time: r.LapTime })),
          }),
        ]}
      />

      <SessionView
        crumbs={crumbs}
        title={`${ev.name} ${year} — ${session.name}`}
        about={`Round ${ev.round} · ${ev.location}, ${ev.country}${date ? ` · ${date}` : ""}`}
        sentences={sentences}
        note={ev.note}
        label={label}
        heading={heading}
        caption={resultsCaption(session.code)}
        results={results}
        topSpeeds={topSpeeds}
        throttle={throttle}
        ctx={ctx}
        generatorHref={buildGeneratorPrefillUrl("session_results")}
        related={related}
      />
    </>
  )
}
