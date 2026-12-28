import { describe, expect, it, vi } from "vitest"
import { fastestFirst, lapTimeSeconds } from "@/lib/f1/lap-order"
import { buildSessionSummaryFacts, summaryToSentences } from "@/lib/f1/session-summary"
import { fetchSessionResults } from "@/lib/plots/server-fetch"

// The Las Vegas race of 2026 as the API sends it: by who finished where, with a gap of 0 for everybody quicker than the winner.
const RACE = [
  { Driver: "VER", LapTime: "1:36.450", LapTimeDelta: 0 },
  { Driver: "NOR", LapTime: "1:36.182", LapTimeDelta: 0 },
  { Driver: "GAS", LapTime: "1:36.057", LapTimeDelta: 0 },
  { Driver: "HAM", LapTime: "1:36.452", LapTimeDelta: 0.002 },
]

vi.mock("@/lib/f1/api", () => ({ apiGet: async () => ({ status: 200, body: RACE }) }))

const seen = (rows: typeof RACE) => rows.map((r) => [r.Driver, r.LapTimeDelta])
const BY_TIME = [["GAS", 0], ["NOR", 0.125], ["VER", 0.393], ["HAM", 0.395]]

describe("fastestFirst", () => {
  it("puts the quickest lap of a race first and counts the gaps from it", () => {
    for (const code of ["R", "S", "FP1"]) expect(seen(fastestFirst(RACE, code)), code).toEqual(BY_TIME)
    expect(RACE[0].Driver).toBe("VER") // the rows it was given stay as they were
  })
  it("keeps the order of qualifying, where a lap from Q1 can beat pole", () => {
    for (const code of ["Q", "SQ"]) expect(fastestFirst(RACE, code), code).toEqual(RACE)
  })
  it("leaves out a driver without a lap time", () => {
    expect(seen(fastestFirst([{ Driver: "BOT", LapTime: "", LapTimeDelta: 0 }, ...RACE], "R"))).toEqual(BY_TIME)
    expect(fastestFirst([], "R")).toEqual([])
  })
  it("reads a lap under a minute, and nothing else than a lap time", () => {
    expect([lapTimeSeconds("0:59.123"), lapTimeSeconds("59.123"), lapTimeSeconds("1:31.373")]).toEqual([59.123, 59.123, 91.373])
    expect([lapTimeSeconds(""), lapTimeSeconds("NaT"), lapTimeSeconds("+1 LAP")]).toEqual([null, null, null])
  })
})

it("names the driver who really had the fastest lap of a race", async () => {
  const got = await fetchSessionResults({ year: 2026, key: 1 }, "R", { fresh: true })
  if (got.kind !== "ok") throw new Error(got.kind)
  const [first, last] = summaryToSentences(buildSessionSummaryFacts(got.data, []), "the race")
  expect(first).toBe("Pierre Gasly set the fastest lap of the race at 1:36.057, 0.125s ahead of Lando Norris.")
  expect(last).toBe("The biggest gap to the quickest lap was Lewis Hamilton, +0.395s.")
})
