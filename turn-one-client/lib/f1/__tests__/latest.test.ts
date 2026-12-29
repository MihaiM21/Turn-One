import { describe, expect, it } from "vitest"

import { namesIn, shapeFinish, shapeStandings, type LatestSession } from "@/lib/f1/latest"
import { NEWS, newsSentences } from "@/lib/site/news"
import { PLANS } from "@/lib/plans"
import { PLOT_CATALOG, sessionFor } from "@/lib/plots/catalog"
import { hasSketch } from "@/components/generator/sketch"
import { getSessionCode } from "@/lib/plots/session-utils"

const PLACES = [
  { driver: "PIA", team: "McLaren", color: "#F47600", start_pos: 5, end_pos: 2 },
  { driver: "VER", team: "Red Bull Racing", color: "#4781D7", start_pos: 2, end_pos: 1 },
  { driver: "CAM", team: "Haas F1 Team", color: null, start_pos: 20, end_pos: 3 },
  { driver: "LIN" },
]
const DRIVERS = { standings: [{ position: 1, points: 341, driver_code: "VER", driver_name: "Max Verstappen", team: "Red Bull" }, { position: 2, points: 0, driver_code: "CAM", driver_name: "A Stand-in", team: "Haas F1 Team" }] }

describe("the last session", () => {
  it("is in the order of the flag, with names for who only drove once", () => {
    const finish = shapeFinish(PLACES, namesIn(DRIVERS))
    expect(finish.map((f) => [f.position, f.name, f.start])).toEqual([[1, "Max Verstappen", 2], [2, "Oscar Piastri", 5], [3, "A Stand-in", 20]])
    expect(finish[2].color).toBe("#909090")
    expect(shapeFinish({ error: "no" })).toEqual([])
  })

  it("gives a team the name and colour its driver has in the session", () => {
    const { drivers, teams } = shapeStandings(DRIVERS, { standings: [{ position: 1, points: 485, team: "Red Bull" }, { points: 3, team: "Nobody" }] }, new Map([["VER", { team: "Red Bull Racing", color: "#4781D7" }]]))
    expect([drivers[0].team, drivers[0].color]).toEqual(["Red Bull Racing", "#4781D7"])
    expect(teams.map((t) => [t.position, t.name, t.color])).toEqual([[1, "Red Bull Racing", "#4781D7"], [2, "Nobody", "#909090"]])
    expect(shapeStandings(null, null, new Map())).toEqual({ drivers: [], teams: [] })
  })

  const session = (more: Partial<LatestSession>) => ({ finish: [], best: [], session: "Race", ...more }) as unknown as LatestSession
  const lap = (Driver: string, name: string, LapTime: string, LapTimeDelta: number) => ({ Driver, name, LapTime, LapTimeDelta })

  it("says what happened from the figures", () => {
    const finish = shapeFinish(PLACES, namesIn(DRIVERS))
    expect(newsSentences(session({ finish, best: [lap("VER", "Max Verstappen", "1:27.335", 0)] }))).toBe(
      "Max Verstappen won from second on the grid, ahead of Oscar Piastri and A Stand-in. The best lap went the same way: 1:27.335. A Stand-in gained the most: 17 places.",
    )
    expect(newsSentences(session({ session: "Qualifying", best: [lap("HAD", "Isack Hadjar", "1:23.956", 0), lap("ANT", "Andrea Kimi Antonelli", "1:24.073", 0.117)] }))).toBe(
      "Isack Hadjar was quickest in qualifying with 1:23.956, 0.117 s ahead of Andrea Kimi Antonelli.",
    )
    expect(newsSentences(session({}))).toBe("")
  })
})

it("promises the plots a free account really has", () => {
  const free = PLOT_CATALOG.filter((p) => !p.isPro).length
  expect(NEWS.drawText).toContain(`${PLOT_CATALOG.length} kinds of plots`)
  expect(NEWS.drawText).toContain(`${free} of them and makes ${Object.values(PLANS)[0].tokens} plots`)
  for (const { key, isPro } of NEWS.plots) expect(!!PLOT_CATALOG.find((p) => p.key === key)?.isPro, key).toBe(!!isPro)
})

it("opens a session the plot works for", () => {
  const plot = (key: string) => PLOT_CATALOG.find((p) => p.key === key)!
  expect(sessionFor(plot("theoretical_best"), "R", ["FP1", "FP2", "FP3", "Q", "R"])).toBe("Q")
  expect(sessionFor(plot("tyre_stint"), "FP2", ["FP1", "SQ", "S", "Q", "R"])).toBe("R")
  expect(sessionFor(plot("tyre_stint"), "S", ["S", "R"])).toBe("S")
  expect(sessionFor(plot("topspeeds"), "FP2", ["FP2", "R"])).toBe("FP2")
  expect(sessionFor(plot("theoretical_best"), "R", ["R"])).toBe("R")
})

it("has a drawing for every plot", () => {
  for (const { key } of PLOT_CATALOG) expect(hasSketch(key), key).toBe(true)
})

it("reads the number of a practice from its name when it has none", () => {
  expect(getSessionCode("Practice 2", "Practice", null)).toBe("FP2")
  expect(getSessionCode("Practice 3", "Practice", 3)).toBe("FP3")
})
