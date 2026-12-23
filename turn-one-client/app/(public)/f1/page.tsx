import type { Metadata } from "next"
import { JsonLd } from "@/components/seo/json-ld"
import { ArchivePage } from "@/components/site-v2/pages/archive"
import { finalSessions, type SeasonCatalog } from "@/lib/f1/catalog"
import { yearPath } from "@/lib/f1/session-manifest"
import { loadSeasonsForStaticPage } from "@/lib/f1/pages"
import { generateBreadcrumbSchema, generateCollectionPageSchema } from "@/lib/seo"
import { ARCHIVE } from "@/lib/site/archive"
import { pageMetadata } from "@/lib/site/metadata"

// Rendered on the first request and then served from ISR; the publish sweep
// (lib/f1/publish.ts) revalidates it the moment a new session lands.
export const revalidate = 600

export const metadata: Metadata = pageMetadata("/f1", ARCHIVE.meta)

const withResults = (cat: SeasonCatalog) => ({ ...cat, events: cat.events.filter((e) => finalSessions(e).length > 0) })

const structuredData = (seasons: SeasonCatalog[], { name, description }: { name: string; description: string }) => [
  generateBreadcrumbSchema([
    { name: "Turn One", url: "/" },
    { name, url: "/f1" },
  ]),
  generateCollectionPageSchema({
    name,
    url: "/f1",
    description,
    items: seasons.map((s) => ({ name: `F1 ${s.year} Season Results & Telemetry`, url: yearPath(s.year) })),
  }),
]

export default async function F1IndexPage() {
  // Fails when the API does, so the last good page stays instead of an empty one.
  const seasons = (await loadSeasonsForStaticPage()).map(withResults).filter((cat) => cat.events.length > 0)
  return (
    <>
      <JsonLd data={structuredData(seasons, { name: ARCHIVE.title, description: ARCHIVE.meta.description })} />
      <ArchivePage seasons={seasons} />
    </>
  )
}
