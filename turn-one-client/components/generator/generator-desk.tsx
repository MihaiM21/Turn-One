"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { MaintenanceScreen } from "@/components/dashboard/maintenance-screen";
import { ShareControls } from "@/components/dashboard/telemetry generator/share-controls";
import { DEFAULT_CHART_SETTINGS } from "@/components/plot-generator/advanced-settings-panel";
import { ALL_DRIVERS_VALUE } from "@/components/plot-generator/all-drivers";
import { useGeneratorCore } from "@/components/plot-generator/use-generator-core";
import { linkClass, mainButtonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { useIsWide } from "@/hooks/use-is-wide";
import { usePageMaintenance } from "@/hooks/usePageMaintenance";
import { usePlan } from "@/hooks/use-plan";
import { usePlotSharing } from "@/hooks/use-plot-sharing";
import { useTokens } from "@/hooks/use-tokens";
import { notifyBalanceChanged } from "@/lib/balance-events";
import { networkRequestCount } from "@/lib/cache/request-cache";
import { drivers_2025, drivers_2026 } from "@/lib/constants/drivers";
import { describeContext, driversUsed, parseSaved, SAVED_KEY, type Saved } from "@/lib/generator/setup";
import { groupThousands } from "@/lib/lap/format";
import { isPlotDataEmpty, isSessionRestricted, PLOT_BY_KEY, PLOT_CATALOG } from "@/lib/plots/catalog";
import { defaultOptionsFor, type PlotFetchContext } from "@/lib/plots/types";
import { logTelemetryRequest } from "@/lib/userService";
import { GENERATOR_LAYOUTS, GENERATOR_PANELS, type GeneratorPanelId } from "@/lib/workbench/levels";

import { PlotPanel } from "./plot-panel";
import { ResultChart } from "./result-chart";
import { Line, SetupPanel } from "./setup-panel";
import { usePlotSetup } from "./use-plot-setup";

const IDS = Object.keys(GENERATOR_PANELS) as GeneratorPanelId[];

const GRID = new Date().getFullYear() === 2026 ? drivers_2026 : drivers_2025;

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
  const setup = usePlotSetup(PLOT_BY_KEY, first, GRID, defaultOptionsFor);
  const { plot, settings } = setup;

  const [coreLine, setCoreLine] = useState<{ text: string; isProblem: boolean } | null>(null);
  const core = useGeneratorCore({
    initialYear: saved.year ?? "2026",
    initialSession: saved.session ?? "FP1",
    defaultSessionPick: "first",
    notify: {
      success: (text) => setCoreLine({ text: `${text}.`, isProblem: false }),
      error: (text) => setCoreLine({ text: `${text}. Try again in a minute.`, isProblem: true }),
    },
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ plotType: plot.key, year: core.selectedYear, session: core.selectedSession }));
    } catch {
      // Without storage the choice is only not remembered.
    }
  }, [plot.key, core.selectedYear, core.selectedSession]);

  const router = useRouter();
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
    if (PLOT_BY_KEY.get(key)?.isPro && !canUsePro) return router.push("/pricing");
    if (key === plot.key) return;
    // A chart of another kind beside this one would mislead.
    setPinned(null);
    setProblem(null);
    setShareProblem(null);
    setup.pick(key);
  };

  // Stacked on a phone, the chart is below the button: go to it once it is there.
  const chart = useRef<HTMLDivElement>(null);
  const isWide = useIsWide();
  useEffect(() => {
    if (made && !isWide) chart.current?.closest("section")?.parentElement?.scrollIntoView({ block: "start" });
    // Only a new chart moves the page, not turning the phone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);

  const make = async () => {
    const ctx: PlotFetchContext = {
      year: Number(core.selectedYear),
      eventName: core.apiEventName,
      sessionName: core.sessionName,
      sessionCode: core.selectedSession,
      allDrivers: GRID,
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

  const result = made?.key === plot.key ? made : null;
  const isOut = userProfile !== null && !hasTokens();

  const setupPanel = (
    <SetupPanel
      core={core}
      setup={setup}
      years={["2025", "2026"]}
      grid={GRID}
      filterToFinished
      note={
        <>
          {coreLine ? <Line isProblem={coreLine.isProblem}>{coreLine.text}</Line> : null}
          {isSessionRestricted(plot, core.selectedSession) ? (
            <Line isProblem>{plot.sessionRestrictionNote ?? `${plot.title} is not available for the selected session.`}</Line>
          ) : null}
        </>
      }
      advanced={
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
      }
      foot={
        <>
          {problem ? (
            <p role="alert" className="pb-2 leading-snug text-lost">
              The plot wasn’t made. {problem}
            </p>
          ) : null}
          {tokenError ? (
            <p role="alert" className="pb-2 leading-snug text-lost">
              Your tokens couldn’t be read or counted. Open the page again in a minute.
            </p>
          ) : null}
          <button type="button" onClick={make} disabled={isMaking || !isAuthenticated || !hasTokens() || !core.apiEventName} className={`${mainButtonClass} w-full`}>
            {isMaking ? "Making the plot …" : "Make the plot · 1 token"}
          </button>
          <p className="pt-1.5 leading-snug text-ink-dim">
            {!isAuthenticated ? (
              "Sign in to make plots."
            ) : isOut ? (
              <>
                You have no tokens left. They refill every month, or{" "}
                <Link href="/store" className={linkClass}>
                  get more for coins
                </Link>
                .
              </>
            ) : userProfile ? (
              `You have ${groupThousands(getTokenCount())} ${getTokenCount() === 1 ? "token" : "tokens"}.`
            ) : (
              "Loading your tokens …"
            )}
          </p>
        </>
      }
    />
  );

  const chartPanel = (
    <Panel
      title={GENERATOR_PANELS.chart}
      className="flex-1"
      tools={
        result || pinned ? (
          <>
            {result && plot.shareable ? (
              <ShareControls def={plot} ctx={result.ctx} settings={settings} captureAt={captureAt} data={result.data} onProblem={setShareProblem} />
            ) : null}
            {pinned ? (
              <button type="button" onClick={() => setPinned(null)} className={toolClass}>
                Stop comparing
              </button>
            ) : (
              <button type="button" onClick={() => setPinned(result)} title="Keep this chart and put the next one beside it" className={toolClass}>
                Pin to compare
              </button>
            )}
          </>
        ) : null
      }
    >
      <div ref={chart}>
        {shareProblem ? <Line isProblem>{shareProblem}</Line> : null}
        <div className={pinned ? "grid grid-cols-1 gap-y-3 @[900px]:grid-cols-2" : undefined}>
          {pinned ? (
            <section aria-label="Pinned chart" className="min-w-0">
              <p className="px-edge pb-1 text-ink-mid">Pinned: {describeContext(pinned.ctx, plot.driverRequirement)}</p>
              <ResultChart plot={plot} data={pinned.data} ctx={pinned.ctx} settings={settings} title={`${plot.title}, pinned`} />
            </section>
          ) : null}
          <section aria-label="Chart" aria-busy={isMaking} className="min-w-0">
            {isMaking ? (
              <p role="status" className="px-edge pb-2 text-ink-mid">
                Loading the plot …
              </p>
            ) : null}
            {result ? (
              <>
                <p className="px-edge pb-1 text-ink-mid">
                  {plot.title} · {describeContext(result.ctx, plot.driverRequirement)}
                </p>
                <ResultChart plot={plot} data={result.data} ctx={result.ctx} settings={settings} />
              </>
            ) : isMaking ? null : (
              <PanelNote>No chart yet. Pick a plot, say what goes in it, then make it.</PanelNote>
            )}
          </section>
        </div>
      </div>
      {captureNode}
    </Panel>
  );

  const panel = (id: GeneratorPanelId) => {
    if (id === "plot") {
      return {
        node: <PlotPanel plots={PLOT_CATALOG} picked={plot.key} onPick={pick} mark={(p) => (p.isPro ? "Pro" : null)} />,
        stacked: "max-stage:h-[300px]",
      };
    }
    return id === "setup" ? { node: setupPanel } : { node: chartPanel, stacked: "scroll-mt-[var(--bar)]" };
  };

  return <Desk page="generator" ids={IDS} names={GENERATOR_PANELS} layouts={GENERATOR_LAYOUTS} panel={panel} />;
}
