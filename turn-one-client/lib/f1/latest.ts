// The newest session with results, and what it did to the championship. The News page, the F1 home of the app
// and the generator's first chart all show this one.

import { cache } from "react"

import { apiGet } from "@/lib/f1/api"
import { eventRef, getEventSessions, getSeasonEvents, type CatalogEvent, type CatalogSession } from "@/lib/f1/catalog"
import { definitelyFuture } from "@/lib/f1/cache-policy"
import { driverName } from "@/lib/f1/driver-names"
import { classifyResponse } from "@/lib/f1/outcome"
import { sessionPath } from "@/lib/f1/session-manifest"
import { readSnapshot, writeSnapshot } from "@/lib/f1/snapshot"
import { fetchSessionResults, fetchThrottleAverages, fetchTopSpeeds, sessionTag, type ResultRow, type ThrottleRow, type TopSpeedRow } from "@/lib/plots/server-fetch"

const TTL = 600

export interface Finisher {
  position: number
  /** Where they started; null when it isn't known. */
  start: number | null
  code: string
  name: string
  team: string
  color: string
}

export interface Standing {
  position: number
  name: string
  team?: string
  points: number
  color: string
}

export interface LatestSession {
  year: number
  round: number
  /** "Abu Dhabi Grand Prix" */
  event: string
  /** The name the generator's API calls go by. */
  officialName: string
  location: string
  country: string
  code: string
  /** "Race" */
  session: string
  /** When it started, by the track's own clock. */
  start: string | null
  /** Its page in the archive. */
  href: string
  /** The order at the flag; empty for a qualifying. */
  finish: Finisher[]
  /** Everybody's best lap, quickest first. */
  best: (ResultRow & { name: string })[]
  topSpeeds: TopSpeedRow[]
  throttle: ThrottleRow[]
  drivers: Standing[]
  teams: Standing[]
}

/** The API's grey for a team it has no colour for, light enough to see on black. */
const NO_COLOUR = "#909090"
const colourOf = (colour: unknown) => (typeof colour === "string" && /^#[0-9a-f]{6}$/i.test(colour) ? colour : NO_COLOUR)

/** Full names from the standings, which also know who only drove once. */
export const namesIn = (rawDrivers: unknown): ReadonlyMap<string, string> =>
  new Map(((rawDrivers as { standings?: RawStanding[] } | null)?.standings ?? []).flatMap((s) => (s?.driver_code && s.driver_name ? [[s.driver_code, s.driver_name] as const] : [])))

const nameOf = (code: string, names?: ReadonlyMap<string, string>) => {
  const ours = driverName(code)
  return ours === code ? (names?.get(code) ?? code) : ours
}

export function shapeFinish(raw: unknown, names?: ReadonlyMap<string, string>): Finisher[] {
  if (!Array.isArray(raw)) return []
  return (raw as { driver?: string; team?: string; color?: string; start_pos?: number; end_pos?: number }[])
    .filter((d) => typeof d?.driver === "string" && Number.isFinite(d.end_pos))
    .map((d) => ({
      position: d.end_pos as number,
      start: Number.isFinite(d.start_pos) ? (d.start_pos as number) : null,
      code: d.driver as string,
      name: nameOf(d.driver as string, names),
      team: d.team ?? "",
      color: colourOf(d.color),
    }))
    .sort((a, b) => a.position - b.position)
}

type RawStanding = { position?: number; points?: number; driver_code?: string; driver_name?: string; team?: string }

/** "Red Bull" in the standings is "Red Bull Racing" in a session, so a team takes its name and colour from one of its drivers. */
export function shapeStandings(rawDrivers: unknown, rawTeams: unknown, seen: ReadonlyMap<string, { team: string; color: string }>): { drivers: Standing[]; teams: Standing[] } {
  const list = (raw: unknown) => ((raw as { standings?: RawStanding[] } | null)?.standings ?? []).filter((s) => Number.isFinite(s?.points))
  const ofTeam = new Map<string, { team: string; color: string }>()
  for (const s of list(rawDrivers)) {
    const now = seen.get(s.driver_code ?? "")
    if (s.team && now?.team && !ofTeam.has(s.team)) ofTeam.set(s.team, now)
  }
  const drivers = list(rawDrivers).map((s, i) => {
    const team = ofTeam.get(s.team ?? "")
    return { position: s.position ?? i + 1, name: s.driver_name ?? s.driver_code ?? "", team: team?.team ?? s.team, points: s.points as number, color: team?.color ?? NO_COLOUR }
  })
  const teams = list(rawTeams).map((s, i) => {
    const team = ofTeam.get(s.team ?? "")
    return { position: s.position ?? i + 1, name: team?.team ?? s.team ?? "", points: s.points as number, color: team?.color ?? NO_COLOUR }
  })
  return { drivers, teams }
}

async function read(endpoint: string, tags: string[]): Promise<unknown> {
  const answer = classifyResponse(await apiGet(endpoint, { revalidate: TTL, tags }))
  return answer.kind === "ok" ? answer.data : null
}

/** The sessions that may have results, newest first. Asks for as few race weekends as it can. */
async function* newestSessions(years: number[]): AsyncGenerator<{ event: CatalogEvent; session: CatalogSession }> {
  for (const year of years) {
    const events = await getSeasonEvents(year)
    for (const event of [...events].reverse()) {
      const sessions = (await getEventSessions(event)).filter((s) => !definitelyFuture(s.start))
      for (const session of sessions.reverse()) yield { event, session }
    }
  }
}

/** How many sessions without results are passed over before giving up: a weekend that was just run. */
const PATIENCE = 6

async function readLatest(now: Date): Promise<LatestSession | null> {
  try {
    const year = now.getUTCFullYear()
    let passed = 0
    for await (const { event, session } of newestSessions([year, year - 1])) {
      const ref = eventRef(event)
      const best = await fetchSessionResults(ref, session.code, { ttl: TTL })
      if (best.kind !== "ok") {
        if (++passed >= PATIENCE) return null
        continue
      }
      const tags = [sessionTag(ref, session.code)]
      const isRace = session.code === "R" || session.code === "S"
      const [places, topSpeeds, throttle, rawDrivers, rawTeams] = await Promise.all([
        isRace ? read(`position-changes-data?year=${ref.year}&gp=${ref.key}&session=${session.code}`, tags) : null,
        fetchTopSpeeds(ref, session.code, { ttl: TTL }),
        fetchThrottleAverages(ref, session.code, { ttl: TTL }),
        read("standings/drivers", tags),
        read("standings/constructors", tags),
      ])
      const names = namesIn(rawDrivers)
      const finish = shapeFinish(places, names)
      const seen = new Map([
        ...best.data.map((r) => [r.Driver, { team: r.Team ?? "", color: colourOf(r.Color) }] as const),
        ...finish.map((f) => [f.code, { team: f.team, color: f.color }] as const),
      ])
      return {
        year: event.year,
        round: event.round,
        event: event.name,
        officialName: event.officialName || event.apiName,
        location: event.location,
        country: event.country,
        code: session.code,
        session: session.name,
        start: session.start,
        href: sessionPath(event.year, event.slug, session.slug),
        finish,
        best: best.data.map((r) => ({ ...r, Color: colourOf(r.Color), name: nameOf(r.Driver, names) })),
        topSpeeds: topSpeeds.kind === "ok" ? topSpeeds.data : [],
        throttle: throttle.kind === "ok" ? throttle.data : [],
        ...shapeStandings(rawDrivers, rawTeams, seen),
      }
    }
  } catch (error) {
    console.error("[f1-latest]", error)
  }
  return null
}

// Shared by every page of this process (globalThis: route bundles can each have their own copy of this module).
// After the first answer nobody waits: the last one is given while a new one is read behind it. After a start that is
// the one the server before had.
type Memo = { at: number; value: LatestSession | null; reading?: Promise<LatestSession | null> }
const g = globalThis as unknown as { __f1Latest?: Memo }
const memo: Memo = (g.__f1Latest ??= readSnapshot<LatestSession>("latest") ?? { at: 0, value: null })

/** Null when the API has nothing or can't be reached, and never had. */
export const getLatestSession = cache(async (): Promise<LatestSession | null> => {
  if (memo.value && Date.now() - memo.at < TTL * 1000) return memo.value
  memo.reading ??= readLatest(new Date())
    .then((found) => {
      if (found) {
        Object.assign(memo, { value: found, at: Date.now() })
        void writeSnapshot("latest", { at: memo.at, value: found })
      }
      return memo.value
    })
    .finally(() => (memo.reading = undefined))
  return memo.value ?? memo.reading
})
