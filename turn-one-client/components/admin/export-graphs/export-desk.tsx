"use client";

import { useState } from "react";

import { AdminsOnly } from "@/components/admin/admins-only";
import { PlotPanel } from "@/components/generator/plot-panel";
import { ResultChart } from "@/components/generator/result-chart";
import { Line, SetupPanel } from "@/components/generator/setup-panel";
import { usePlotSetup } from "@/components/generator/use-plot-setup";
import { DEFAULT_CHART_SETTINGS } from "@/components/plot-generator/advanced-settings-panel";
import { ALL_DRIVERS_VALUE } from "@/components/plot-generator/all-drivers";
import { useGeneratorCore } from "@/components/plot-generator/use-generator-core";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { drivers_2025, drivers_2026 } from "@/lib/constants/drivers";
import { EXPORTABLE_PLOTS, isPlotDataEmpty, isSessionRestricted, PLOT_BY_KEY, resolvePlotKey } from "@/lib/plots/catalog";
import { sessionToExportType } from "@/lib/plots/session-utils";
import { defaultOptionsFor, type PlotDefinition, type PlotFetchContext } from "@/lib/plots/types";
import { GENERATOR_LAYOUTS, GENERATOR_PANELS, type GeneratorPanelId } from "@/lib/workbench/levels";
import type { ExportPreset, OutputSizeKey } from "@/types/export-types";

import { ChartErrorBoundary } from "./chart-error-boundary";
import { OutputSizes } from "./output-sizes";
import { Presets } from "./presets";
import { Queue } from "./queue";
import { useExport } from "./use-export";

const IDS = Object.keys(GENERATOR_PANELS) as GeneratorPanelId[];
const YEARS = ["2026", "2025", "2024", "2023"];

// The image-mode track comparison is not tuned for export, so admins get the drawn one.
const optionsFor = (def: PlotDefinition): Record<string, unknown> => ({
  ...defaultOptionsFor(def),
  ...(def.key === "track_comparison" ? { experimental: true } : {}),
});

/** The plot generator for admins: a queue of charts, drawn at social sizes and downloaded. */
export function ExportDesk() {
  return (
    <AdminsOnly title={GENERATOR_PANELS.plot}>
      <Export />
    </AdminsOnly>
  );
}

function Export() {
  const [coreLine, setCoreLine] = useState<{ text: string; isProblem: boolean } | null>(null);
  const core = useGeneratorCore({
    initialYear: YEARS[0],
    initialSession: "R",
    defaultSessionPick: "last",
    notify: {
      success: (text) => setCoreLine({ text: `${text}.`, isProblem: false }),
      error: (text) => setCoreLine({ text: `${text}. Try again in a minute.`, isProblem: true }),
    },
  });
  const year = Number(core.selectedYear);
  const grid = year === 2026 ? drivers_2026 : drivers_2025;
  const first = PLOT_BY_KEY.get("session_results") ?? EXPORTABLE_PLOTS[0];
  const setup = usePlotSetup(PLOT_BY_KEY, first, grid, optionsFor, { ...DEFAULT_CHART_SETTINGS, showDataLabels: true });
  const { plot, settings } = setup;

  const [queued, setQueued] = useState<string[]>([]);
  const [sizes, setSizes] = useState<OutputSizeKey[]>(["ig_square"]);
  const [applied, setApplied] = useState<string | null>(null);
  const exporter = useExport();

  const [preview, setPreview] = useState<{ of: string; data: unknown; error: string | null; isLoading: boolean } | null>(null);
  /** A preview is of one plot at one race; choosing another puts it away. */
  const of = `${plot.key}|${core.selectedEventName}|${core.selectedSession}`;
  const shown = preview?.of === of ? preview : null;

  const sessionType = sessionToExportType(core.selectedSession);
  const scope = plot.scope ?? "session";

  const warning = (() => {
    if (scope !== "session") return null;
    if (isSessionRestricted(plot, core.selectedSession)) {
      return plot.sessionRestrictionNote ?? `${plot.title} is not available for the selected session. The preview will likely show no data.`;
    }
    if (!plot.sessionTypes.includes(sessionType)) {
      return `${plot.title} is only available for ${plot.sessionTypes.join(" / ").toLowerCase()} sessions. The preview will likely show no data.`;
    }
    return null;
  })();

  const ctxFor = (def: PlotDefinition): PlotFetchContext | null => {
    if (!core.selectedEventName && scope === "session") return null;
    return {
      year,
      eventName: core.apiEventName,
      sessionName: core.sessionName,
      sessionCode: core.selectedSession,
      allDrivers: grid,
      driver1: setup.driver1 === ALL_DRIVERS_VALUE ? undefined : setup.driver1,
      driver2: setup.driver2,
      multiDrivers: setup.multiDrivers,
      options: def.key === plot.key ? setup.options : optionsFor(def),
      token: localStorage.getItem("token") || "",
    };
  };
  const ctx = ctxFor(plot);

  const show = async () => {
    if (!ctx) return;
    const invalid = plot.validate?.(ctx);
    if (invalid) return setPreview({ of, data: null, error: invalid, isLoading: false });
    setPreview({ of, data: null, error: null, isLoading: true });
    // A late answer for a plot that is no longer picked is stored under its own key, and not shown.
    try {
      const data = await plot.fetch(ctx);
      setPreview((p) => (p?.of === of ? { of, data, error: null, isLoading: false } : p));
    } catch (e) {
      setPreview((p) => (p?.of === of ? { of, data: null, error: String(e), isLoading: false } : p));
    }
  };

  const exportCharts = (keys: string[]) =>
    exporter.run({
      keys,
      sizes,
      settings,
      ctxFor: ctx ? ctxFor : () => null,
      shown: shown && shown.data !== null ? { key: plot.key, data: shown.data } : null,
      event: core.selectedEventName,
      session: core.selectedSession,
    });

  const apply = (preset: ExportPreset) => {
    setQueued(
      preset.chartKeys.map(resolvePlotKey).filter((k) => {
        const def = PLOT_BY_KEY.get(k);
        return def !== undefined && def.exportable !== false;
      }),
    );
    setSizes(preset.outputSizes);
    setApplied(preset.name);
  };

  const isQueued = queued.includes(plot.key);
  const toggle = (key: string) => {
    setApplied(null);
    setQueued((q) => (q.includes(key) ? q.filter((k) => k !== key) : [...q, key]));
  };

  const setupPanel = (
    <SetupPanel
      core={core}
      setup={setup}
      years={YEARS}
      grid={grid}
      note={
        <>
          {coreLine ? <Line isProblem={coreLine.isProblem}>{coreLine.text}</Line> : null}
          {warning ? <Line isProblem>{warning}</Line> : null}
        </>
      }
      advancedNote="An export sets its own chart height and line width for each size."
      foot={
        <>
          {exporter.status ? (
            <p role={exporter.status.isProblem ? "alert" : "status"} className={`pb-2 leading-snug ${exporter.status.isProblem ? "text-lost" : "text-ink-mid"}`}>
              {exporter.status.text}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={show} disabled={shown?.isLoading || !ctx} className={`${mainButtonClass} flex-1`}>
              {shown?.isLoading ? "Loading the preview …" : "Preview"}
            </button>
            <button type="button" aria-pressed={isQueued} onClick={() => toggle(plot.key)} className={buttonClass}>
              {isQueued ? "Take out of queue" : "Add to queue"}
            </button>
            <button type="button" disabled={exporter.isExporting || !sizes.length || !ctx} onClick={() => exportCharts([plot.key])} className={buttonClass}>
              {exporter.isExporting ? "Exporting …" : "Export this one"}
            </button>
          </div>
          <p className="pt-1.5 leading-snug text-ink-dim">
            {!ctx ? "Waiting for the list of races." : !sizes.length ? "Pick a size to export." : "Admins use no tokens here."}
          </p>
        </>
      }
    >
      <OutputSizes picked={sizes} onChange={setSizes} />
      <Queue
        keys={queued}
        sizes={sizes.length}
        isExporting={exporter.isExporting}
        onRemove={toggle}
        onClear={() => setQueued([])}
        onExport={() => exportCharts(queued)}
      />
      {applied ? <Line>Using the preset “{applied}”.</Line> : null}
      <Presets sessionType={sessionType} chartKeys={queued} outputSizes={sizes} onApply={apply} />
    </SetupPanel>
  );

  const chartPanel = (
    <Panel
      title={GENERATOR_PANELS.chart}
      className="flex-1"
      tools={
        shown?.data != null ? (
          <button type="button" disabled={exporter.isExporting || !sizes.length} onClick={() => exportCharts([plot.key])} className={toolClass}>
            Download
          </button>
        ) : null
      }
    >
      <p className="px-edge pb-1 text-ink-mid">
        {plot.title} · {core.selectedEventName || "no race yet"} · {core.selectedSession}
      </p>
      {!shown ? (
        <PanelNote>No preview yet. Press Preview to draw this chart.</PanelNote>
      ) : shown.isLoading ? (
        <p role="status" className="px-edge text-ink-mid">
          Loading the data …
        </p>
      ) : shown.error !== null ? (
        <p role="alert" className="px-edge leading-snug text-lost">
          No data. {/404/.test(shown.error) ? "This session hasn’t been recorded yet." : shown.error}
        </p>
      ) : !shown.data || isPlotDataEmpty(plot, shown.data) || !ctx ? (
        <PanelNote>No data for this session.</PanelNote>
      ) : (
        <ChartErrorBoundary resetKey={of}>
          <ResultChart plot={plot} data={shown.data} ctx={ctx} settings={settings} />
        </ChartErrorBoundary>
      )}
      {exporter.drawing}
    </Panel>
  );

  const panel = (id: GeneratorPanelId) => {
    if (id === "plot") {
      return {
        node: <PlotPanel plots={EXPORTABLE_PLOTS} picked={plot.key} onPick={setup.pick} mark={(p) => (queued.includes(p.key) ? "Queued" : null)} />,
        stacked: "max-stage:h-[300px]",
      };
    }
    return { node: id === "setup" ? setupPanel : chartPanel };
  };

  return <Desk page="admin-export" ids={IDS} names={GENERATOR_PANELS} layouts={GENERATOR_LAYOUTS} panel={panel} />;
}
