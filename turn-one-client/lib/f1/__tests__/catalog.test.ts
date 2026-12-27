import { beforeEach, describe, expect, it, vi } from "vitest"
import type { CacheMode } from "@/lib/f1/api"

// Fake F1 API: three played events, one Qualifying session each. `cached` is what
// Next's data cache would serve (can be stale); `fresh` is what the API serves now.
type Answer = { status: number; body?: unknown; error?: string }
const world: { cached: Record<number, Answer>; fresh: Record<number, Answer> } = { cached: {}, fresh: {} }
let calls: { endpoint: string; fresh: boolean }[] = []

const rows = (seed: number) =>
  ["VER", "NOR", "LEC", "HAM", "RUS", "PIA", "ALO", "GAS"].map((Driver, i) => ({ Driver, Team: "T", LapTime: `1:2${i}.${seed}${i}`, LapTimeDelta: i / 10 }))
const ok = (seed: number): Answer => ({ status: 200, body: rows(seed) })

vi.mock("@/lib/f1/api", async (orig) => {
  const real = await orig<typeof import("@/lib/f1/api")>()
  return {
    ...real,
    apiGet: async (endpoint: string, cache: CacheMode): Promise<Answer> => {
      const isFresh = cache === "no-store"
      calls.push({ endpoint, fresh: isFresh })
      if (endpoint === "seasons/2026/events") {
        return { status: 200, body: { events: [1, 2, 3].map((k) => ({ name: `E${k} Grand Prix`, official_name: `E${k}`, location: "L", country: "C", key: 100 + k })) } }
      }
      const sess = endpoint.match(/seasons\/2026\/events\/(\d+)\/sessions/)
      if (sess) return { status: 200, body: { sessions: [{ name: "Qualifying", start_date: "2026-03-07T16:00:00", end_date: "2026-03-07T17:00:00" }] } }
      const key = Number(endpoint.match(/gp=(\d+)/)?.[1])
      return (isFresh ? world.fresh : world.cached)[key]
    },
  }
})

// What the server before this one saved.
const saved = new Map<string, { at: number; value: unknown }>()
vi.mock("@/lib/f1/snapshot", () => ({
  readSnapshot: (name: string) => saved.get(name) ?? null,
  writeSnapshot: async (name: string, snapshot: { at: number; value: unknown }) => void saved.set(name, structuredClone(snapshot)),
}))

async function load() {
  vi.resetModules()
  ;(globalThis as { __f1CatalogMemo?: unknown }).__f1CatalogMemo = undefined
  const mod = await import("@/lib/f1/catalog")
  return mod
}
const statuses = (cat: Awaited<ReturnType<Awaited<ReturnType<typeof load>>["getSeasonCatalog"]>>) => cat.events.map((e) => e.sessions[0].status)

describe("season catalog", () => {
  beforeEach(() => {
    calls = []
    saved.clear()
    world.cached = { 101: ok(1), 102: ok(2), 103: ok(3) }
    world.fresh = { 101: ok(1), 102: ok(2), 103: ok(3) }
  })

  it("publishes every session with distinct data", async () => {
    const { getSeasonCatalog } = await load()
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "final"])
  })

  it("heals a stale cached COPY once the API serves correct data (cache from before the fix)", async () => {
    world.cached[102] = ok(1) // cached answer duplicates event 1
    const { getSeasonCatalog } = await load()
    const cat = await getSeasonCatalog(2026)
    expect(statuses(cat)).toEqual(["final", "final", "final"])
    expect(calls.some((c) => c.fresh && c.endpoint.includes("gp=102"))).toBe(true)
    expect(cat.events[1].sessions[0].results?.[0].LapTime).toBe("1:20.20") // the fresh data, not the stale copy
  })

  it("heals a stale cached EMPTY", async () => {
    world.cached[103] = { status: 200, body: [] }
    const { getSeasonCatalog } = await load()
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "final"])
  })

  it("still hides a session whose data is really a copy", async () => {
    world.cached[102] = ok(1)
    world.fresh[102] = ok(1)
    const { getSeasonCatalog } = await load()
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "suspect", "final"])
  })

  it("does not re-probe published sessions fresh (no extra upstream load)", async () => {
    const { getSeasonCatalog } = await load()
    await getSeasonCatalog(2026)
    expect(calls.filter((c) => c.fresh)).toHaveLength(0)
  })

  it("keeps a published session through a transient failure on refresh", async () => {
    const { getSeasonCatalog } = await load()
    await getSeasonCatalog(2026)
    world.cached[101] = { status: 0, error: "connection reset" }
    // expire the memo without dropping the last known catalog
    const memo = (globalThis as unknown as { __f1CatalogMemo: Map<number, { at: number }> }).__f1CatalogMemo
    memo.get(2026)!.at = 0
    const again = await getSeasonCatalog(2026) // stale-while-revalidate: returns immediately
    expect(statuses(again)).toEqual(["final", "final", "final"])
    await new Promise((r) => setTimeout(r, 20)) // let the background refresh finish
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "final"])
  })

  it("shares one build between concurrent readers", async () => {
    const { getSeasonCatalog } = await load()
    await Promise.all([getSeasonCatalog(2026), getSeasonCatalog(2026), getSeasonCatalog(2026)])
    expect(calls.filter((c) => c.endpoint === "seasons/2026/events")).toHaveLength(1)
  })
})

describe("a server that has just started", () => {
  const settle = () => new Promise((r) => setTimeout(r, 20))
  /** One server runs and stops; what it saved is `minutes` old when the next one starts. */
  async function restartAfter(minutes: number) {
    const before = await load()
    await before.getSeasonCatalog(2026)
    await settle()
    for (const snapshot of saved.values()) snapshot.at -= minutes * 60_000
    calls = []
    return load()
  }

  beforeEach(() => {
    calls = []
    saved.clear()
    world.cached = { 101: ok(1), 102: ok(2), 103: { status: 200, body: [] } }
    world.fresh = { ...world.cached }
  })

  it("has the seasons of the one before at once, and reads them again behind the page", async () => {
    const { getSeasonCatalog } = await restartAfter(60)
    world.cached[103] = world.fresh[103] = ok(3) // published in between
    const started = getSeasonCatalog(2026)
    expect(statuses(await started)).toEqual(["final", "final", "pending"])
    await settle()
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "final"])
    expect(statuses(saved.get("catalog-2026")?.value as never)).toEqual(["final", "final", "final"])
  })

  it("opens although the API doesn't answer", async () => {
    const { getSeasonCatalog } = await restartAfter(60)
    world.cached = world.fresh = { 101: { status: 503 }, 102: { status: 503 }, 103: { status: 503 } }
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "pending"])
    await settle()
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "pending"])
  })

  it("asks for nothing when it was away for a moment", async () => {
    const { getSeasonCatalog } = await restartAfter(1)
    await getSeasonCatalog(2026)
    await settle()
    expect(calls).toHaveLength(0)
  })

  it("doesn't answer from what was saved once a session is published", async () => {
    const { getSeasonCatalog, invalidateCatalog } = await restartAfter(1)
    world.cached[103] = world.fresh[103] = ok(3)
    invalidateCatalog(2026)
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "final", "final"])
  })

  it("keeps the last whole catalog, not one with holes", async () => {
    const { getSeasonCatalog } = await load()
    world.cached[102] = world.fresh[102] = { status: 503 }
    expect(statuses(await getSeasonCatalog(2026))).toEqual(["final", "error", "pending"])
    await settle()
    expect(saved.size).toBe(0)
  })

  it("waits for a season to be read again before it goes on to the next", async () => {
    const { warmCatalogs } = await restartAfter(60)
    await warmCatalogs([2026])
    expect(calls.filter((c) => c.endpoint.includes("results"))).not.toHaveLength(0)
    expect(saved.get("catalog-2026")?.at).toBeGreaterThan(Date.now() - 5_000)
  })

  it("doesn't make every page wait for the same slow build", async () => {
    vi.useFakeTimers()
    try {
      const { getSeasonCatalog } = await load()
      let answer = () => {}
      world.cached[101] = new Promise<Answer>((r) => (answer = () => r(ok(1)))) as unknown as Answer
      const first = expect(getSeasonCatalog(2026)).rejects.toThrow("warming up")
      await vi.advanceTimersByTimeAsync(10_000)
      await first
      const second = expect(getSeasonCatalog(2026)).rejects.toThrow("warming up")
      await vi.advanceTimersByTimeAsync(500)
      await second
      answer()
      await vi.advanceTimersByTimeAsync(0)
      expect(statuses(await getSeasonCatalog(2026))[0]).toBe("final")
      expect(calls.filter((c) => c.endpoint === "seasons/2026/events")).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
