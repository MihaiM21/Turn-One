"use client"

import { ChartSpline, Crosshair, Swords, Users } from "lucide-react"
import {
  fetchCornerDuel,
  fetchTeammateBattle,
  fetchThrottleBrakeComparison,
  fetchTrackComparison,
  fetchTrackComparisonPlot,
} from "@/lib/dataAcquisition"
import { ThrottleBrakeComparisonGraph } from "@/components/dashboard/telemetry generator/plots/throttle-brake-comparison"
import { TrackComparisonGraph } from "@/components/dashboard/telemetry generator/plots/track-comparison"
import { CornerDuelGraph } from "@/components/dashboard/telemetry generator/plots/corner-duel"
import { TeammateBattleGraph } from "@/components/dashboard/telemetry generator/plots/teammate-battle"
import type { ThrottleBrakeComparisonData, TrackComparisonData } from "@/types/plot-types"
import type { CornerDuelData, TeammateBattleData } from "@/types/plot-types-v2"
import type { PlotDefinition, PlotFetchContext } from "../types"

const CATEGORY = "Comparisons"

/**
 * track_comparison is drawn from the telemetry, or comes as an image that the
 * API made, with our mark on it.
 */
export type TrackComparisonResult =
  | { mode: "image"; url: string }
  | { mode: "data"; data: TrackComparisonData }

const requireTwoDistinctDrivers = (ctx: PlotFetchContext): string | null =>
  !ctx.driver1 || !ctx.driver2 || ctx.driver1 === ctx.driver2
    ? "Please select two different drivers"
    : null

export const COMPARISON_PLOTS: PlotDefinition[] = [
  {
    key: "track_comparison",
    explainer: {
      whatItShows: "A map of the circuit coloured by which of the two drivers was quicker through each part of the lap.",
      howToRead: [
        "Each coloured segment belongs to whoever was faster there.",
        "Follow the lap around and see where each driver gains — the colour changes at the point the advantage swaps.",
      ],
      whatToLookFor:
        "Advantages usually cluster by corner type. One driver dominating the long straights points to less wing or more engine power; an advantage through the slow, twisty sections usually means more downforce or more confidence on the brakes.",
      glossary: [
        { term: "Sector", definition: "One of three timed parts the lap is divided into." },
        { term: "Downforce", definition: "Aerodynamic grip pressing the car into the track. More of it means faster corners but a slower top speed." },
      ],
    },
    title: "H2H Track Comparison",
    shortTitle: "Track H2H",
    description: "Head-to-head track comparison visualization",
    icon: Users,
    category: CATEGORY,
    sessionTypes: ["RACE", "QUALIFYING", "PRACTICE"],
    driverRequirement: { kind: "pair" },
    options: [
      {
        id: "asPicture",
        label: "As a picture",
        type: "toggle",
        defaultValue: false,
        help: "The same map as a finished image with our mark on it, to save or post.",
      },
    ],
    validate: requireTwoDistinctDrivers,
    emptyMessage: "No track comparison data available",
    fetch: async (ctx): Promise<TrackComparisonResult | null> => {
      const { token, year, eventName, sessionName, driver1, driver2, options } = ctx
      if (!driver1 || !driver2 || driver1 === driver2) return null
      if (options.asPicture) {
        const url = await fetchTrackComparisonPlot(token, year, eventName, sessionName, driver1, driver2, "v2")
        return { mode: "image", url }
      }
      const data = await fetchTrackComparison(token, year, eventName, sessionName, driver1, driver2, "v2")
      return { mode: "data", data: data as TrackComparisonData }
    },
    render: (data, settings, ctx) => {
      const result = data as TrackComparisonResult | null
      if (!result) return null
      if (result.mode === "data") return <TrackComparisonGraph data={result.data} advancedSettings={settings} />
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={result.url}
          alt={`${ctx?.driver1 ?? ""} and ${ctx?.driver2 ?? ""} on the circuit, each part in the colour of who was quicker`}
          className="mx-auto block w-auto max-w-full object-contain"
          style={{ height: settings.chartHeight }}
        />
      )
    },
    isEmpty: (data) => {
      const result = data as TrackComparisonResult | null
      if (!result) return true
      if (result.mode === "image") return !result.url
      return !result.data || !result.data.telemetry || result.data.telemetry.length === 0
    },
  },
  {
    key: "throttle_brake",
    explainer: {
      whatItShows: "Throttle and brake inputs for two drivers, plotted around a lap of the circuit.",
      howToRead: [
        "The horizontal axis is distance around the lap, so both drivers line up at the same corners.",
        "Throttle rises to 100% on the straights and drops to zero under braking.",
        "Drag across the chart to zoom into one corner.",
      ],
      whatToLookFor:
        "The interesting moments are the transitions. Braking a few metres later, or getting back to full throttle earlier out of a corner, is worth real lap time — and a driver who has to lift mid-corner is usually fighting the car.",
      glossary: [
        { term: "Trail braking", definition: "Easing off the brake gradually while turning in, rather than releasing it all at once." },
        { term: "Lift", definition: "Briefly coming off the throttle mid-corner, normally to settle a car that is sliding." },
      ],
    },
    domainZoomable: true,
    title: "H2H Throttle & Brake",
    shortTitle: "Throttle/Brake",
    description: "Compare throttle and brake inputs across drivers on their fastest laps",
    icon: ChartSpline,
    category: CATEGORY,
    sessionTypes: ["RACE", "QUALIFYING", "PRACTICE"],
    driverRequirement: { kind: "pair" },
    validate: requireTwoDistinctDrivers,
    emptyMessage: "No throttle & brake comparison data available",
    fetch: async ({ token, year, eventName, sessionName, driver1, driver2 }) => {
      if (!driver1 || !driver2 || driver1 === driver2) return null
      return await fetchThrottleBrakeComparison(token, year, eventName, sessionName, driver1, driver2, "v2")
    },
    render: (data, settings) =>
      data ? (
        <ThrottleBrakeComparisonGraph data={data as ThrottleBrakeComparisonData} advancedSettings={settings} />
      ) : null,
    isEmpty: (data) => {
      const d = data as ThrottleBrakeComparisonData | null
      return !d || !d.telemetry || d.telemetry.length === 0
    },
    stats: (data) => {
      const d = data as ThrottleBrakeComparisonData | null
      if (!d?.telemetry?.length) return []
      const share = (driver: string, holds: (p: { throttle: number; brake: number }) => boolean) => {
        const lap = d.telemetry.filter((p) => p.driver === driver)
        return `${Math.round((lap.filter(holds).length / Math.max(1, lap.length)) * 100)}%`
      }
      return [d.driver1, d.driver2].flatMap((driver) => [
        { label: `${driver} at full throttle`, value: share(driver, (p) => p.throttle >= 98), sub: "of the lap" },
        { label: `${driver} on the brakes`, value: share(driver, (p) => p.brake > 0), sub: "of the lap" },
      ])
    },
  },
  {
    key: "corner_duel",
    title: "Corner Duel",
    shortTitle: "Corner Duel",
    description: "Corner-by-corner telemetry comparison between two drivers",
    icon: Crosshair,
    category: CATEGORY,
    isPro: true,
    sessionTypes: ["RACE", "QUALIFYING", "PRACTICE"],
    driverRequirement: { kind: "pair" },
    validate: requireTwoDistinctDrivers,
    emptyMessage: "No corner duel data returned for the selected drivers/session",
    fetch: async ({ year, eventName, sessionName, driver1, driver2 }) => {
      if (!driver1 || !driver2 || driver1 === driver2) return null
      return (await fetchCornerDuel(year, eventName, sessionName, driver1, driver2)) as CornerDuelData
    },
    render: (data, settings) =>
      data ? <CornerDuelGraph data={data as CornerDuelData} advancedSettings={settings} /> : null,
    isEmpty: (data) => {
      const d = data as CornerDuelData | null
      return !d || !d.corners || d.corners.length === 0
    },
  },
  {
    key: "teammate_battle",
    title: "Teammate Battle",
    shortTitle: "Teammates",
    description: "Head-to-head quali/race records per team",
    icon: Swords,
    category: CATEGORY,
    isPro: true,
    scope: "season",
    sessionTypes: ["RACE", "QUALIFYING", "PRACTICE"],
    driverRequirement: { kind: "none" },
    emptyMessage: "No teammate battle data returned for the selected season",
    fetch: async ({ year }) => (await fetchTeammateBattle(year)) as TeammateBattleData,
    render: (data, settings) => (
      <TeammateBattleGraph data={data as TeammateBattleData} advancedSettings={settings} />
    ),
    isEmpty: (data) => {
      const d = data as TeammateBattleData | null
      return !d || !d.teams || d.teams.length === 0
    },
    stats: (data, ctx) => {
      const d = data as TeammateBattleData | null
      if (!d) return null
      const withDiff = d.teams.map((t) => ({
        ...t,
        raceDiff: Math.abs(t.race_h2h[0] - t.race_h2h[1]),
      }))
      const mostDominant = [...withDiff].sort((a, b) => b.raceDiff - a.raceDiff)[0]
      const closest = [...withDiff].sort((a, b) => a.raceDiff - b.raceDiff)[0]
      return [
        { label: "Most Dominant", value: mostDominant ? `${mostDominant.race_h2h[0]}-${mostDominant.race_h2h[1]}` : "-", sub: mostDominant?.team },
        { label: "Closest Battle", value: closest ? `${closest.race_h2h[0]}-${closest.race_h2h[1]}` : "-", sub: closest?.team },
        { label: "Teams", value: d.teams.length },
        { label: "Season", value: ctx.year },
      ]
    },
  },
]
