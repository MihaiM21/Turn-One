import { getLatestSession } from "@/lib/f1/latest"

// Read by the app's F1 pages. What it asks upstream is kept for ten minutes (lib/f1/latest.ts).
export const dynamic = "force-dynamic"

export async function GET() {
  const latest = await getLatestSession()
  return latest
    ? Response.json(latest, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=600" } })
    : Response.json({ message: "The last session can’t be read right now." }, { status: 503 })
}
