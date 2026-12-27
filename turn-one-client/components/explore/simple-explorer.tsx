"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { ChartViewport } from "@/components/plot-viewport/chart-viewport"
import { useGeneratorCore } from "@/components/plot-generator/use-generator-core"
import { ALL_DRIVERS_VALUE } from "@/components/plot-generator/driver-selection-panel"
import { GoButton, GoLink, SMALL } from "@/components/site-v2/ui"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ExplainerPanel } from "./explainer-panel"
import { DriverPicker, Picker, Toggle } from "./explorer-controls"
import {
  SIMPLE_MODE_QUESTIONS,
  plotsForQuestion,
  questionsForSession,
  type SimpleModeQuestion,
} from "@/lib/plots/simple-mode"
import { PLOT_CATALOG, isPlotDataEmpty, isSessionRestricted } from "@/lib/plots/catalog"
import { defaultOptionsFor, type PlotDefinition, type PlotFetchContext } from "@/lib/plots/types"
import { drivers_2025, drivers_2026 } from "@/lib/constants/drivers"
import { ExternalApiError } from "@/lib/data-fetcher"
import { isTransientUpstreamStatus, messageForStatus } from "@/lib/api-error-message"
import { EXPLORE, eventOptions, sessionOptions } from "@/lib/site/explore"
import { cn } from "@/lib/utils"

// The last season with data for every session: new ones stopped in October 2026.
const OPENING_YEAR = "2025"

/** Chart settings tuned for reading rather than for exporting. */
const SIMPLE_CHART_SETTINGS = {
  showGrid: true,
  showLegend: true,
  animateChart: true,
  chartHeight: 520,
  lineThickness: 2,
  showDataLabels: false,
}

type Result =
  | { status: "idle" }
  | { status: "loading" }
  /**
   * `key` is the plot this data was fetched for. Every plot has its own data
   * shape, so rendering one plot's data through another's render function
   * throws — and switching question renders once with the previous result
   * before the fetch effect can reset it. The key makes that mismatch
   * detectable; see hasMatchingResult.
   */
  | { status: "ready"; key: string; data: unknown; ctx: PlotFetchContext }
  | { status: "empty"; message: string }
  | { status: "not_ready" }
  /** The data service is failing rather than the data being missing. */
  | { status: "unavailable"; message: string }
  | { status: "error"; message: string }

/**
 * Chooses an opening driver selection so a visitor sees a real chart before
 * touching any control. They can change it afterwards via the picker.
 *
 * `pool` is ordered by how likely a driver is to actually have data for the
 * session — see deriveDriverPool.
 */
function pickDefaultDrivers(pool: string[], def: PlotDefinition) {
  const requirement = def.driverRequirement

  switch (requirement.kind) {
    case "pair":
      return { driver1: pool[0], driver2: pool[1] }
    case "single":
      return { driver1: pool[0] }
    case "multi":
      return { multiDrivers: pool.slice(0, requirement.max ?? 3) }
    default:
      return {}
  }
}

export function SimpleExplorer() {
  const core = useGeneratorCore({
    initialYear: OPENING_YEAR,
    initialSession: "R",
    // Simple Mode opens on the most interesting session of the weekend.
    defaultSessionPick: "last",
  })

  const [questionId, setQuestionId] = useState(SIMPLE_MODE_QUESTIONS[0].id)
  const [plotKey, setPlotKey] = useState<string | null>(null)
  const [driver1, setDriver1] = useState("")
  const [driver2, setDriver2] = useState("")
  const [multiDrivers, setMultiDrivers] = useState<string[]>([])
  const [result, setResult] = useState<Result>({ status: "idle" })
  /** Bumped by the retry button to re-run the fetch effect. */
  const [retryCount, setRetryCount] = useState(0)
  const [customiseOpen, setCustomiseOpen] = useState(false)
  // Read once, so the lists do not change from one render to the next.
  const [now] = useState(() => Date.now())

  const driverPool = core.selectedYear === "2025" ? drivers_2025 : drivers_2026

  const availableQuestions = useMemo(
    () => questionsForSession(core.selectedSession),
    [core.selectedSession],
  )

  const question: SimpleModeQuestion | undefined =
    availableQuestions.find((q) => q.id === questionId) ?? availableQuestions[0]

  const answers = useMemo(() => {
    if (!question) return []
    return plotsForQuestion(question).filter(
      (def) => !isSessionRestricted(def, core.selectedSession),
    )
  }, [question, core.selectedSession])

  const plot = answers.find((def) => def.key === plotKey) ?? answers[0]
  const requirement = plot?.driverRequirement
  const needsDrivers = requirement != null && requirement.kind !== "none"

  // Seed a sensible opening selection. Runs again when the real driver pool
  // arrives, replacing the season-list guess.
  const plotKeyForDrivers = plot?.key
  useEffect(() => {
    if (!plot) return
    const defaults = pickDefaultDrivers(driverPool, plot)
    setDriver1(defaults.driver1 ?? "")
    setDriver2(defaults.driver2 ?? "")
    setMultiDrivers(defaults.multiDrivers ?? [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plotKeyForDrivers, driverPool])

  const eventName = core.apiEventName
  const sessionName = core.sessionName
  const sessionCode = core.selectedSession
  const year = core.selectedYear

  // Fetch as soon as everything needed is known, so a first-time visitor gets a
  // real chart without pressing anything. Unlike the expert generator this
  // costs no token: the page is public and only uses free plots.
  useEffect(() => {
    if (!plot || !eventName) return

    let cancelled = false
    const ctx: PlotFetchContext = {
      year: Number(year),
      eventName,
      sessionName,
      sessionCode,
      allDrivers: driverPool,
      options: defaultOptionsFor(plot),
      token: "",
      driver1: driver1 && driver1 !== ALL_DRIVERS_VALUE ? driver1 : undefined,
      driver2: driver2 || undefined,
      multiDrivers,
    }

    setResult({ status: "loading" })
    plot
      .fetch(ctx)
      .then((data) => {
        if (cancelled) return
        if (isPlotDataEmpty(plot, data)) {
          setResult({
            status: "empty",
            message: plot.emptyMessage ?? "No data for this session yet.",
          })
          return
        }
        setResult({ status: "ready", key: plot.key, data, ctx })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        // No upstream data for this session (since 2026-10 that's every session after
        // F1's timing paywall) — not a failure on our side.
        const notReady =
          error instanceof ExternalApiError &&
          (error.code === "data_not_available" || error.status === 404 || error.status === 503)
        if (notReady) {
          setResult({ status: "not_ready" })
          return
        }
        // A gateway error means the service is struggling; worth retrying.
        if (error instanceof ExternalApiError && isTransientUpstreamStatus(error.status)) {
          setResult({ status: "unavailable", message: messageForStatus(error.status) })
          return
        }
        setResult({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => {
      cancelled = true
    }
  }, [plot, eventName, sessionName, sessionCode, year, driverPool, driver1, driver2, multiDrivers, retryCount])

  /** Carries the current selection into the expert generator. */
  const openInGenerator = useCallback(() => {
    if (!plot) return
    try {
      localStorage.setItem(
        "generator:last",
        JSON.stringify({ plotType: plot.key, year, session: sessionCode }),
      )
    } catch {
      /* the query parameter below still carries the plot type */
    }
  }, [plot, year, sessionCode])

  /** True only when the loaded data belongs to the plot now on screen. */
  const hasMatchingResult = result.status === "ready" && plot != null && result.key === plot.key

  const headline = useMemo(() => {
    if (result.status !== "ready" || !plot?.stats || result.key !== plot.key) return null
    const stats = plot.stats(result.data, result.ctx)
    const top = stats?.[0]
    if (!top) return null
    return top.sub ? `${top.label}: ${top.sub} — ${top.value}` : `${top.label}: ${top.value}`
  }, [result, plot])

  const events = eventOptions(core.availableEvents, now)
  const linkButton = "min-h-11 text-bone lg:min-h-10 underline underline-offset-4 hover:text-white disabled:opacity-50"

  return (
    // The chart's own buttons have tooltips.
    <TooltipProvider delayDuration={150}>
      <div role="group" aria-label={EXPLORE.questions} className="mt-10 grid border-t border-bone/15 sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-5">
        {availableQuestions.map((item) => {
          const active = item.id === question?.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setQuestionId(item.id)
                setPlotKey(null)
              }}
              aria-pressed={active}
              className={cn(
                "group flex flex-col gap-1.5 border-b-2 py-3.5 text-left transition-colors lg:justify-start",
                active ? "border-bone" : "border-bone/15 hover:border-bone-dim",
              )}
            >
              <span className={cn("font-display text-2xl leading-none tracking-normal group-hover:text-white", active ? "text-bone" : "text-bone-dim")}>
                {item.question}
              </span>
              <span className={cn(SMALL, !active && "max-sm:hidden")}>{item.blurb}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <p className="text-bone">
            {year} · {core.selectedEventName || "Loading…"} · {sessionName}
          </p>
          <button type="button" aria-expanded={customiseOpen} onClick={() => setCustomiseOpen((open) => !open)} className={linkButton}>
            {customiseOpen ? EXPLORE.hide : EXPLORE.change}
          </button>
        </div>
        {customiseOpen && (
          <div className="mt-3">
            <div className="grid gap-4 sm:grid-cols-[8rem_minmax(0,22rem)_minmax(0,14rem)]">
              <Picker
                label="Year"
                value={year}
                options={["2025", "2026"].map((y) => ({ value: y, label: y }))}
                empty="Select year"
                onChange={core.setSelectedYear}
              />
              <Picker label="Round" value={core.selectedEventName} options={events} empty={events.length ? "Select round" : "Loading…"} onChange={core.setSelectedEventName} />
              <Picker label="Session" value={sessionCode} options={sessionOptions(core.availableSessions, now)} empty="Select session" onChange={core.setSelectedSession} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-6 text-base">
              <button type="button" onClick={core.useLatestRace} disabled={!events.length || core.isResolvingLatestRace} className={linkButton}>
                {core.isResolvingLatestRace ? EXPLORE.findingLatest : EXPLORE.latest}
              </button>
              <button type="button" onClick={core.handleRefreshSessions} disabled={core.isRefreshingSessions} className={linkButton}>
                {core.isRefreshingSessions ? EXPLORE.refreshing : EXPLORE.refresh}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Outright, not behind a button: "how do two drivers compare?" means nothing until you can say which two. */}
      {plot && needsDrivers && requirement && (
        <div className="mt-6">
          <DriverPicker
            requirement={requirement}
            allDrivers={driverPool}
            driver1={driver1}
            driver2={driver2}
            multiDrivers={multiDrivers}
            onDriver1Change={setDriver1}
            onDriver2Change={setDriver2}
            onMultiDriversChange={setMultiDrivers}
          />
        </div>
      )}

      {plot && (
        <div className="mt-10 grid gap-x-10 gap-y-12 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            {answers.length > 1 && (
              <div role="group" aria-label="Charts" className="mb-4 flex flex-wrap gap-1.5">
                {answers.map((def) => (
                  <Toggle key={def.key} isOn={def.key === plot.key} onClick={() => setPlotKey(def.key)}>
                    {def.shortTitle}
                  </Toggle>
                ))}
              </div>
            )}

            {headline && <p className="font-figures mb-3 text-xl font-semibold tabular-nums text-bone">{headline}</p>}

            <div className="border-t border-bone/15 pt-4">
              {hasMatchingResult && result.status === "ready" ? (
                <ChartViewport title={plot.title} domainZoomable={plot.domainZoomable}>
                  {({ isExpanded }) =>
                    plot.render(
                      result.data,
                      {
                        ...SIMPLE_CHART_SETTINGS,
                        chartHeight: isExpanded
                          ? Math.max(400, Math.round(window.innerHeight * 0.92) - 110)
                          : SIMPLE_CHART_SETTINGS.chartHeight,
                      },
                      result.ctx,
                    )
                  }
                </ChartViewport>
              ) : (
                <StatusPanel
                  // A ready-but-mismatched result means the next fetch has
                  // not started yet; show it as loading rather than as data.
                  result={result.status === "ready" ? { status: "loading" } : result}
                  onRetry={() => setRetryCount((count) => count + 1)}
                  driverHint={needsDrivers}
                />
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <GoLink href={`/generator?plot=${plot.key}`} onClick={openInGenerator} compact>
                {EXPLORE.generator}
              </GoLink>
              <p className={SMALL}>{EXPLORE.chartTypes(PLOT_CATALOG.length)}</p>
            </div>
          </div>

          {plot.explainer && <ExplainerPanel explainer={plot.explainer} />}
        </div>
      )}
    </TooltipProvider>
  )
}

/** Everything the chart area shows when there is no chart to show. */
function StatusPanel({
  result,
  onRetry,
  driverHint,
}: {
  result: Exclude<Result, { status: "ready" }>
  onRetry: () => void
  /** Suggest changing drivers — some pairings genuinely have no data. */
  driverHint?: boolean
}) {
  const base = "flex min-h-[320px] flex-col items-start gap-3 pt-6 lg:min-h-[520px]"

  if (result.status === "loading" || result.status === "idle") {
    return (
      <div className={base} role="status">
        <p className="text-bone-mid">{EXPLORE.loading}</p>
      </div>
    )
  }

  const [title, message] =
    result.status === "not_ready"
      ? [EXPLORE.noData, EXPLORE.paywall]
      : result.status === "unavailable"
        ? [EXPLORE.unavailable, result.message]
        : [result.status === "empty" ? EXPLORE.empty : EXPLORE.failed, result.message]

  return (
    <div className={base} role="alert">
      <p className="font-semibold text-bone">{title}</p>
      <p className="max-w-[60ch] text-bone-mid">{message}</p>
      {driverHint && (result.status === "empty" || result.status === "error") && <p className={SMALL}>{EXPLORE.otherDriver}</p>}
      <GoButton tone="quiet" compact onClick={onRetry}>
        {EXPLORE.retry}
      </GoButton>
    </div>
  )
}
