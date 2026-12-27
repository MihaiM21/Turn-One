"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { MaintenanceScreen } from "@/components/dashboard/maintenance-screen";
import { ShareControls } from "@/components/dashboard/telemetry generator/share-controls";
import { AdvancedSettingsPanel, DEFAULT_CHART_SETTINGS } from "@/components/plot-generator/advanced-settings-panel";
import { ALL_DRIVERS_VALUE } from "@/components/plot-generator/all-drivers";
import { PlotOptionsPanel } from "@/components/plot-generator/plot-options-panel";
import { useGeneratorCore } from "@/components/plot-generator/use-generator-core";
import { PageHead } from "@/components/shell/page-head";
import { InBar } from "@/components/shell/shell-context";
import { linkClass, mainButtonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { toolClass } from "@/components/workbench/panel";
import { useIsWide } from "@/hooks/use-is-wide";
import { useLatestSession } from "@/hooks/use-latest-session";
import { usePageMaintenance } from "@/hooks/usePageMaintenance";
import { usePlan } from "@/hooks/use-plan";
import { usePlotSharing } from "@/hooks/use-plot-sharing";
import { useTokens } from "@/hooks/use-tokens";
import { notifyBalanceChanged } from "@/lib/balance-events";
import { networkRequestCount } from "@/lib/cache/request-cache";
import { describeContext, driversUsed, parseSaved, SAVED_KEY, type Saved } from "@/lib/generator/setup";
import { groupThousands } from "@/lib/lap/format";
import { isPlotDataEmpty, isSessionRestricted, PLOT_BY_KEY, PLOT_CATALOG, sessionFor } from "@/lib/plots/catalog";
import { getSessionCode } from "@/lib/plots/session-utils";
import { defaultOptionsFor, type PlotFetchContext } from "@/lib/plots/types";
import { logTelemetryRequest } from "@/lib/userService";

import { DriverGrid } from "./driver-grid";
import { Gallery } from "./gallery";
import { SeasonScale } from "./season-scale";
import { Line } from "./setup-panel";
import { MadeChart, Poster, useHeight } from "./stage";
import { useGrid } from "./use-grid";
import { usePlotSetup } from "./use-plot-setup";

const YEARS = ["2026", "2025"];

const PRESETS = [
  { name: "Default", patch: { ...DEFAULT_CHART_SETTINGS, showDataLabels: true } },
  { name: "Minimal", patch: { showGrid: false, showLegend: true, animateChart: false, chartHeight: "700", lineThickness: "3", showDataLabels: false } },
  { name: "Detailed", patch: { showGrid: true, showLegend: true, animateChart: true, chartHeight: "900", lineThickness: "2", showDataLabels: true } },
  { name: "Clean", patch: { showGrid: false, showLegend: false, animateChart: false, chartHeight: "600", lineThickness: "2", showDataLabels: false } },
];

interface Made {
  key: string;
  data: unknown;
  ctx: PlotFetchContext;
}

/** Frees the blob URL held by an image-mode result (track_comparison). */
function releaseImageUrl(data: unknown) {
  const r = data as { mode?: string; url?: string } | null | undefined;
  if (r && r.mode === "image" && typeof r.url === "string") URL.revokeObjectURL(r.url);
}

export function GeneratorDesk() {
  const { isDisabled, message, loading } = usePageMaintenance("generator");
  if (loading) return null;
  if (isDisabled) return <MaintenanceScreen slug="generator" message={message} />;
  return <Generator />;
}

function readSaved(): Saved {
  try {
    return parseSaved(localStorage.getItem(SAVED_KEY));
  } catch {
    return {};
  }
}

function Generator() {
  const fromUrl = useSearchParams().get("plot");
  const [saved] = useState(readSaved);
  const first = PLOT_BY_KEY.get(fromUrl ?? "") ?? PLOT_BY_KEY.get(saved.plotType ?? "") ?? PLOT_BY_KEY.get("topspeeds") ?? PLOT_CATALOG[0];

  const [coreLine, setCoreLine] = useState<{ text: string; isProblem: boolean } | null>(null);
  const core = useGeneratorCore({
    initialYear: YEARS.includes(saved.year ?? "") ? saved.year : YEARS[0],
    initialSession: sessionFor(first, saved.session ?? "R", ["R", "Q"]),
    defaultSessionPick: "last",
    notify: {
      success: (text) => setCoreLine({ text: `${text}.`, isProblem: false }),
      error: (text) => setCoreLine({ text: `${text}. Try again in a minute.`, isProblem: true }),
    },
  });

  const grid = useGrid(core.selectedYear);
  const codes = grid.map((d) => d.code);
  const setup = usePlotSetup(PLOT_BY_KEY, first, codes, defaultOptionsFor);
  const { plot } = setup;

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ plotType: plot.key, year: core.selectedYear, session: core.selectedSession }));
    } catch {
      // Without storage the choice is only not remembered.
    }
  }, [plot.key, core.selectedYear, core.selectedSession]);

  const { atLeast, loading: isPlanLoading } = usePlan();
  // Closed while the plan isn't known, so a Pro plot can't be picked during the round trip.
  const canUsePro = !isPlanLoading && atLeast("PRO");

  const { isAuthenticated } = useAuth();
  const authToken = localStorage.getItem("token");
  const { userProfile, hasTokens, getTokenCount, deductToken, error: tokenError } = useTokens(authToken);

  const [isMaking, setMaking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [shareProblem, setShareProblem] = useState<string | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  /** A chart held beside the next one. */
  const [pinned, setPinned] = useState<Made | null>(null);
  const { captureAt, captureNode } = usePlotSharing();

  // The image of a replaced result is freed, unless it is the one pinned.
  const pinnedData = useRef<unknown>(null);
  useEffect(() => {
    pinnedData.current = pinned?.data ?? null;
  }, [pinned]);
  useEffect(() => {
    const data = made?.data;
    return () => {
      if (data !== pinnedData.current) releaseImageUrl(data);
    };
  }, [made]);

  const pick = (key: string) => {
    if (key === plot.key) return;
    // A chart of another kind beside this one would mislead.
    setPinned(null);
    setProblem(null);
    setShareProblem(null);
    setup.pick(key);
    // A plot about qualifying, picked while the race is open, opens qualifying.
    const next = PLOT_BY_KEY.get(key);
    if (next) core.setSelectedSession(sessionFor(next, core.selectedSession, core.availableSessions.map((s) => getSessionCode(s.name, s.type, s.number))));
  };

  // Stacked on a phone, the chart is below the button: go to it once it is there.
  const chart = useRef<HTMLDivElement>(null);
  const isWide = useIsWide();
  useEffect(() => {
    if (made && !isWide) chart.current?.closest("section")?.scrollIntoView({ block: "start" });
    // Only a new chart moves the page, not turning the phone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);

  const make = async () => {
    const ctx: PlotFetchContext = {
      year: Number(core.selectedYear),
      eventName: core.apiEventName,
      sessionName: core.sessionName,
      sessionCode: core.selectedSession,
      allDrivers: codes,
      driver1: setup.driver1 === ALL_DRIVERS_VALUE ? undefined : setup.driver1,
      driver2: setup.driver2,
      multiDrivers: setup.multiDrivers,
      options: setup.options,
      token: authToken ?? "",
    };

    setMaking(true);
    setProblem(null);
    setShareProblem(null);
    let isMade = false;
    let failure: string | undefined;
    const started = performance.now();
    // What comes wholly from the cache costs nothing upstream, so it costs no token either. Only one
    // plot is made at a time, so the counter tells whose requests these were.
    const requestsBefore = networkRequestCount();
    let wasCached = false;

    try {
      const invalid = plot.validate?.(ctx);
      if (invalid) throw new Error(invalid);
      if (isSessionRestricted(plot, ctx.sessionCode)) throw new Error(plot.sessionRestrictionNote ?? `${plot.title} is not available for the selected session.`);

      const data = await plot.fetch(ctx);
      if (isPlotDataEmpty(plot, data)) throw new Error(plot.emptyMessage ?? "No data returned for the selected session.");

      setMade({ key: plot.key, data, ctx });
      isMade = true;
      wasCached = networkRequestCount() === requestsBefore;
      if (!wasCached) {
        if (await deductToken()) notifyBalanceChanged();
        else console.warn("Failed to deduct token after successful plot generation");
      }
    } catch (error) {
      console.error("Error generating plot:", error);
      failure = (error as Error).message || "Something went wrong.";
      setProblem(failure);
    } finally {
      setMaking(false);
      // Every attempt is recorded for the usage page of admins; nothing waits for it.
      if (authToken) {
        void logTelemetryRequest(authToken, {
          plotType: plot.key,
          year: Number(core.selectedYear),
          eventName: core.selectedEventName,
          session: core.selectedSession,
          drivers: driversUsed(plot.driverRequirement, setup),
          durationMs: Math.round(performance.now() - started),
          success: isMade,
          tokensUsed: isMade && !wasCached ? 1 : 0,
          errorMessage: failure,
        });
      }
    }
  };

  const latest = useLatestSession();
  const [stageHeight, stageRef] = useHeight();
  const [isDressing, setDressing] = useState(false);

  // Nobody meets an empty page: the speeds of the last session are read anyway, so that chart is there from the start.
  const isLatest = !!latest && String(latest.year) === core.selectedYear && [latest.officialName, latest.event].includes(core.selectedEventName) && latest.code === core.selectedSession;
  const given: Made | null =
    plot.key === "topspeeds" && isLatest && latest.topSpeeds.length && setup.options.topSpeedType === "telemetry"
      ? {
          key: plot.key,
          data: latest.topSpeeds,
          ctx: { year: latest.year, eventName: latest.event, sessionName: latest.session, sessionCode: latest.code, allDrivers: codes, options: setup.options, token: "" },
        }
      : null;
  const own = made?.key === plot.key ? made : null;
  const result = own ?? given;
  const scope = plot.scope ?? "session";
  // "FORMULA 1 … GRAND PRIX 2026" is for the API; people call it by its short name.
  const describe = (ctx: PlotFetchContext) => {
    if (scope !== "session") return scope === "season" ? `The ${ctx.year} season` : "Whole careers";
    const event = core.availableEvents.find((e) => e.official_name === ctx.eventName);
    return describeContext(event ? { ...ctx, eventName: event.name } : ctx, plot.driverRequirement);
  };
  const isOut = userProfile !== null && !hasTokens();
  const isRestricted = isSessionRestricted(plot, core.selectedSession);

  // A chart nobody gave a height fills the stage; what is saved or shared keeps the usual one.
  const room = stageHeight - (plot.stats ? 150 : 40);
  const settings = setup.settings;
  const shown = setup.chartSettings.chartHeight === DEFAULT_CHART_SETTINGS.chartHeight && isWide && room > 0 ? { ...settings, chartHeight: Math.max(300, Math.min(900, room)) } : settings;

  const race = (
    <section aria-label="What goes in it" className="screen flex-none">
      <SeasonScale
        years={YEARS}
        year={core.selectedYear}
        onYear={core.setSelectedYear}
        events={core.availableEvents}
        picked={core.selectedEventName}
        onPick={core.setSelectedEventName}
        sessions={core.availableSessions}
        session={core.selectedSession}
        onSession={core.setSelectedSession}
        scope={scope}
      />
      {coreLine ? <Line isProblem={coreLine.isProblem}>{coreLine.text}</Line> : null}
      {isRestricted ? <Line isProblem>{plot.sessionRestrictionNote ?? `${plot.title} is not available for the selected session.`}</Line> : null}
      <DriverGrid requirement={plot.driverRequirement} grid={grid} setup={setup} />
      {plot.options?.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,360px))] items-start border-t border-panel-line pt-3 [&>*]:border-t-0">
          <PlotOptionsPanel options={plot.options} values={setup.options} onChange={setup.setOption} />
        </div>
      ) : null}
    </section>
  );

  const tools = (
    <div className="flex h-14 flex-none items-center gap-1 overflow-x-auto pl-edge pr-2 [scrollbar-width:none]">
      <div className="mr-auto min-w-0 pr-3">
        <h2 className="truncate font-semibold leading-tight text-ink">{plot.title}</h2>
        <p className="truncate text-fine leading-tight text-ink-dim">{result ? describe(result.ctx) : plot.description}</p>
      </div>
      {own && plot.shareable ? <ShareControls def={plot} ctx={own.ctx} settings={settings} captureAt={captureAt} data={own.data} onProblem={setShareProblem} /> : null}
      {pinned ? (
        <button type="button" onClick={() => setPinned(null)} className={toolClass}>
          Stop comparing
        </button>
      ) : own ? (
        <button type="button" onClick={() => setPinned(own)} title="Keep this chart and put the next one beside it" className={toolClass}>
          Pin to compare
        </button>
      ) : null}
      <button type="button" aria-expanded={isDressing} aria-pressed={isDressing} onClick={() => setDressing(!isDressing)} className={toolClass}>
        Look
      </button>
    </div>
  );

  const stage = (
    <section aria-label="Chart" aria-busy={isMaking} className="screen relative flex min-h-0 flex-1 flex-col max-stage:scroll-mt-[var(--bar)]">
      {tools}
      {shareProblem ? <Line isProblem>{shareProblem}</Line> : null}
      <div className="flex min-h-0 flex-1 max-stage:flex-col">
        <div ref={stageRef} className="@container flex min-h-[320px] min-w-0 flex-1 flex-col overflow-auto [scrollbar-color:var(--panel-edge)_transparent] [scrollbar-width:thin]">
          <div ref={chart} className="flex flex-1 flex-col">
            {result ? (
              <div className={pinned ? "grid grid-cols-1 gap-6 px-edge pb-2 @[900px]:grid-cols-2" : "px-edge pb-1"}>
                {pinned ? (
                  <div className="min-w-0">
                    <p className="pb-1 text-ink-mid">Pinned: {describe(pinned.ctx)}</p>
                    <MadeChart plot={plot} data={pinned.data} ctx={pinned.ctx} settings={shown} title={`${plot.title}, pinned`} />
                  </div>
                ) : null}
                <div className="min-w-0">
                  {pinned ? <p className="pb-1 text-ink-mid">{describe(result.ctx)}</p> : null}
                  <MadeChart plot={plot} data={result.data} ctx={result.ctx} settings={shown} />
                </div>
              </div>
            ) : (
              <Poster plot={plot} />
            )}
          </div>
        </div>
        {isDressing ? (
          <div className="flex-none overflow-auto border-panel-line max-stage:border-t stage:w-[290px] stage:border-l">
            <AdvancedSettingsPanel open onOpenChange={() => setDressing(false)} settings={setup.chartSettings} onChange={setup.changeChart}>
              <Choices label="Ready-made looks" className="pt-3">
                {PRESETS.map((p) => (
                  <Choice
                    key={p.name}
                    name={p.name}
                    isOn={Object.entries(p.patch).every(([k, v]) => setup.chartSettings[k as keyof typeof p.patch] === v)}
                    onClick={() => setup.changeChart(p.patch)}
                  />
                ))}
              </Choices>
            </AdvancedSettingsPanel>
          </div>
        ) : null}
      </div>
      {isMaking ? (
        <p role="status" className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-card bg-panel-raised px-4 py-2.5 font-medium text-ink shadow-[0_14px_44px_#000c]">
          Drawing it…
        </p>
      ) : null}
      {captureNode}
    </section>
  );

  // It can be looked at and read about, not made.
  const isForPro = !!plot.isPro && isAuthenticated && !isPlanLoading && !canUsePro;

  const says = isForPro ? (
    `${plot.title} comes with Pro.`
  ) : problem ? (
    <span role="alert" className="text-lost">
      The plot wasn’t made. {problem}
    </span>
  ) : tokenError ? (
    <span role="alert" className="text-lost">
      Your tokens couldn’t be read or counted. Open the page again in a minute.
    </span>
  ) : !isAuthenticated ? (
    "Sign in to make plots."
  ) : isOut ? (
    <>
      No tokens left. They refill every month, or{" "}
      <Link href="/store" className={linkClass}>
        get more for coins
      </Link>
      .
    </>
  ) : !own && given ? (
    "This one is free: it comes with the last session. Pick another race or another plot to make your own."
  ) : userProfile ? (
    `You have ${groupThousands(getTokenCount())} ${getTokenCount() === 1 ? "token" : "tokens"}.`
  ) : (
    "Loading your tokens…"
  );

  return (
    <>
      <InBar>{isWide ? <PageHead isTitle /> : <span className="flex-1" />}</InBar>
      <div data-desk className="flex flex-col bg-panel text-sm font-medium leading-normal text-ink tabular-nums stage:h-[calc(100dvh-var(--bar))]">
        {isWide ? null : <PageHead isTitle />}
        <div className="grid min-h-0 flex-1 gap-[var(--desk-gap)] p-[var(--desk-gap)] stage:grid-cols-[330px_minmax(0,1fr)] min-[1800px]:grid-cols-[480px_minmax(0,1fr)]">
          <Gallery plots={PLOT_CATALOG} picked={plot.key} onPick={pick} isLocked={(p) => !!p.isPro && !canUsePro} />
          <div className="flex min-h-0 min-w-0 flex-col gap-[var(--desk-gap)]">
            {race}
            {stage}
            <div className="flex flex-none flex-wrap items-center gap-x-4 gap-y-2 py-1 pl-2 max-stage:sticky max-stage:bottom-[calc(54px+env(safe-area-inset-bottom))] max-stage:z-10 max-stage:-mx-[var(--desk-gap)] max-stage:bg-panel max-stage:px-4 max-stage:py-2.5">
              <p className="min-w-0 flex-1 basis-[260px] text-pretty leading-snug text-ink-mid">{says}</p>
              {isForPro ? (
                <Link href="/pricing" className={`${mainButtonClass} max-sm:w-full lg:h-9 lg:px-5`}>
                  See plans
                </Link>
              ) : (
                <button type="button" onClick={make} disabled={isMaking || isRestricted || !isAuthenticated || !hasTokens() || !core.apiEventName} className={`${mainButtonClass} max-sm:w-full lg:h-9 lg:px-5`}>
                  {isMaking ? "Drawing it…" : "Make the plot · 1 token"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
