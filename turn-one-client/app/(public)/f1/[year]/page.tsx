import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"
import { JsonLd } from "@/components/seo/json-ld"
import { SeasonPage } from "@/components/site-v2/pages/archive"
import { UpstreamUnavailableError, finalSessions } from "@/lib/f1/catalog"
import { loadSeason } from "@/lib/f1/pages"
import { eventPath, supportedYears, yearPath } from "@/lib/f1/session-manifest"
import { generateBreadcrumbSchema, generateCollectionPageSchema, generateSEO } from "@/lib/seo"
import { socialImage } from "@/lib/site/social"

export const revalidate = 600
export const dynamicParams = true
export function generateStaticParams() {
  return []
}

interface Props {
  params: Promise<{ year: string }>
}

const load = cache(async (yearParam: string) => {
  const cat = await loadSeason(yearParam)
  const events = cat.events.filter((e) => finalSessions(e).length > 0)
  if (events.length === 0) {
    if (cat.events.some((e) => e.sessions.some((s) => s.status === "error"))) throw new UpstreamUnavailableError(`season ${cat.year}`, "results probes failed")
    notFound()
  }
  return { year: cat.year, events }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await params
  const { events } = await load(year)
  return generateSEO({
    title: `F1 ${year} Season Results & Telemetry`,
    description: `Session results and telemetry for the ${events.length} Formula 1 ${year} Grands Prix so far: qualifying and race lap-time classifications, sprints, top speeds and throttle charts. Free, no account.`,
    url: yearPath(year),
    image: socialImage("/f1"),
    keywords: [`F1 ${year} results`, `Formula 1 ${year} qualifying results`, `F1 ${year} telemetry`],
  })
}

export default async function YearHubPage({ params }: Props) {
  const { year: yearParam } = await params
  const { year, events } = await load(yearParam)
  const crumbs = [
    { name: "F1 Sessions", href: "/f1" },
    { name: `${year} Season`, href: yearPath(year) },
  ]

  const structuredData = (
    <JsonLd
      data={[
        generateBreadcrumbSchema([{ name: "Turn One", url: "/" }, ...crumbs.map((c) => ({ name: c.name, url: c.href }))]),
        generateCollectionPageSchema({
          name: `F1 ${year} Season Results & Telemetry`,
          url: yearPath(year),
          description: `Session results and telemetry for the ${events.length} Formula 1 ${year} Grands Prix with published data.`,
          items: events.map((e) => ({ name: `${e.event.name} ${year}`, url: eventPath(year, e.event.slug) })),
        }),
      ]}
    />
  )

  return (
    <>
      {structuredData}
      <SeasonPage year={year} events={events} years={supportedYears()} />
    </>
  )
}
