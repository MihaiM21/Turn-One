import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { JsonLd } from "@/components/seo/json-ld"
import { EventPage } from "@/components/site-v2/pages/event"
import { assertPublished, finalSessions } from "@/lib/f1/catalog"
import { formatSessionDate, loadSeason, resolveEvent, shortName } from "@/lib/f1/pages"
import { eventPath, sessionPath, yearPath } from "@/lib/f1/session-manifest"
import { generateBreadcrumbSchema, generateCollectionPageSchema, generateSEO } from "@/lib/seo"

export const revalidate = 600
export const dynamicParams = true
export function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ year: string; event: string }>
}

const load = cache(async (yearParam: string, eventParam: string) => {
  const cat = await loadSeason(yearParam)
  const entry = resolveEvent(cat, eventParam, (slug) => eventPath(yearParam, slug))
  if (!assertPublished(entry)) notFound()
  return entry
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year, event } = await params
  const entry = await load(year, event)
  const { event: ev } = entry
  const names = finalSessions(entry).map((s) => s.name)
  return generateSEO({
    title: `${shortName(ev.name)} ${year} Results & Telemetry`,
    description: `${ev.name} ${year} at ${ev.location}, ${ev.country}: ${names.join(", ")} results with lap-time classification, top speeds and throttle telemetry. Free, no account.`,
    url: eventPath(year, ev.slug),
    keywords: [`${ev.name} ${year}`, `${shortName(ev.name)} ${year} results`, `${ev.name} ${year} qualifying`, ev.location],
  })
}

export default async function EventHubPage({ params }: Props) {
  const { year, event: eventParam } = await params
  const entry = await load(year, eventParam)
  const { event: ev, sessions } = entry
  const crumbs = [
    { name: "F1 Sessions", href: "/f1" },
    { name: `${year} Season`, href: yearPath(year) },
    { name: ev.name, href: eventPath(year, ev.slug) },
  ]
  const raceDate = formatSessionDate(sessions.find((s) => s.slug === "race")?.start ?? sessions[sessions.length - 1]?.start ?? null)

  return (
    <>
      <JsonLd
        data={[
          generateBreadcrumbSchema([{ name: "Turn One", url: "/" }, ...crumbs.map((c) => ({ name: c.name, url: c.href }))]),
          generateCollectionPageSchema({
            name: `${ev.name} ${year} Results & Telemetry`,
            url: eventPath(year, ev.slug),
            description: `Session results and telemetry for the ${ev.name} ${year}.`,
            items: finalSessions(entry).map((s) => ({ name: `${ev.name} ${year} ${s.name}`, url: sessionPath(year, ev.slug, s.slug) })),
          }),
        ]}
      />
      <EventPage year={year} event={ev} sessions={sessions} crumbs={crumbs} date={raceDate} />
    </>
  )
}
