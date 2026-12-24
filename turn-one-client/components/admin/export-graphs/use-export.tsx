"use client";

import JSZip from "jszip";
import { useRef, useState } from "react";

import { exportedLine, exportFilename, zipName } from "@/lib/generator/export";
import { exportChartAsBlob, triggerDownload } from "@/lib/export/chart-exporter";
import { FOOTER_HEIGHT, OUTPUT_SIZES } from "@/lib/export/output-sizes";
import { isPlotDataEmpty, PLOT_BY_KEY } from "@/lib/plots/catalog";
import type { PlotDefinition, PlotFetchContext } from "@/lib/plots/types";
import { SITE_CONFIG } from "@/lib/seo";
import type { OutputSizeKey } from "@/types/export-types";
import type { AdvancedPlotSettings } from "@/types/plot-types";

import { ChartErrorBoundary } from "./chart-error-boundary";
import { OffscreenRenderer } from "./offscreen-renderer";

interface Job {
  plot: PlotDefinition;
  settings: AdvancedPlotSettings;
  data: unknown;
  ctx: PlotFetchContext;
  size: OutputSizeKey;
}

interface Asked {
  keys: string[];
  sizes: OutputSizeKey[];
  settings: AdvancedPlotSettings;
  /** What a plot is made from. Null when no race is picked. */
  ctxFor: (def: PlotDefinition) => PlotFetchContext | null;
  /** Data already shown in the preview, so the picture is what was seen. */
  shown: { key: string; data: unknown } | null;
  event: string;
  session: string;
}

export interface Status {
  text: string;
  isProblem: boolean;
}

const frame = () => new Promise((done) => requestAnimationFrame(done));

/** Draws each picked plot off screen at each size and downloads it: one picture, or a zip of them. */
export function useExport() {
  const [job, setJob] = useState<Job | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [isExporting, setExporting] = useState(false);
  const node = useRef<HTMLDivElement>(null);
  const say = (text: string) => setStatus({ text, isProblem: false });
  const fail = (text: string) => setStatus({ text, isProblem: true });

  const picture = async (next: Job, asked: Asked) => {
    const size = OUTPUT_SIZES[next.size];
    setJob(next);
    // Three frames: React commits, the chart sees its new size and draws again, the browser paints.
    await frame();
    await frame();
    await frame();
    await new Promise((done) => setTimeout(done, 500));
    if (!node.current) throw new Error("Offscreen node missing");
    return exportChartAsBlob({
      node: node.current,
      size,
      branding: "footer",
      brandingMeta: { eventName: next.ctx.eventName || "F1", year: next.ctx.year, sessionLabel: asked.session, siteUrl: SITE_CONFIG.url },
      chartTitle: next.plot.title,
    });
  };

  const run = async (asked: Asked) => {
    const { keys, sizes } = asked;
    if (!keys.length || !sizes.length) return fail("Pick at least one chart and one size.");
    setExporting(true);
    try {
      const found: { plot: PlotDefinition; ctx: PlotFetchContext; data: unknown }[] = [];
      for (const [i, key] of keys.entries()) {
        const plot = PLOT_BY_KEY.get(key);
        const ctx = plot && asked.ctxFor(plot);
        if (!plot || !ctx) continue;
        say(`Loading data ${i + 1} of ${keys.length}: ${plot.shortTitle} …`);
        let data: unknown = null;
        try {
          data = asked.shown?.key === key ? asked.shown.data : await plot.fetch(ctx);
        } catch (e) {
          console.warn(`Fetch failed for ${key}`, e);
        }
        if (!isPlotDataEmpty(plot, data)) found.push({ plot, ctx, data });
      }
      if (!found.length) return fail("Nothing was exported: none of the picked charts has data. Pick another race or session.");

      const total = found.length * sizes.length;
      const zip = total > 1 ? new JSZip() : null;
      let done = 0;
      for (const { plot, ctx, data } of found) {
        for (const size of sizes) {
          say(`Drawing image ${++done} of ${total}: ${plot.shortTitle} …`);
          const settings: AdvancedPlotSettings = {
            ...asked.settings,
            chartHeight: OUTPUT_SIZES[size].height - FOOTER_HEIGHT,
            lineThickness: OUTPUT_SIZES[size].lineThickness,
            showDataLabels: true,
            textScale: OUTPUT_SIZES[size].textScale,
            animateChart: false,
            isExport: true,
          };
          const blob = await picture({ plot, settings, data, ctx, size }, asked);
          const pair: [string, string] | undefined = plot.driverRequirement.kind === "pair" ? [ctx.driver1 ?? "all", ctx.driver2 ?? ""] : undefined;
          const name = exportFilename({ event: asked.event, session: asked.session, plot: plot.key, pair, size });
          if (zip) zip.file(name, blob);
          else triggerDownload(blob, name);
        }
      }
      if (zip) triggerDownload(await zip.generateAsync({ type: "blob" }), zipName(asked.event, asked.session));
      say(exportedLine(total, keys.length - found.length));
    } catch (e) {
      fail(`The export stopped. ${String(e)}`);
    } finally {
      setExporting(false);
      setJob(null);
    }
  };

  const drawing = job ? (
    <OffscreenRenderer ref={node} width={OUTPUT_SIZES[job.size].width} height={OUTPUT_SIZES[job.size].height - FOOTER_HEIGHT}>
      <ChartErrorBoundary resetKey={`${job.plot.key}:${job.size}`}>{job.plot.render(job.data, job.settings, job.ctx)}</ChartErrorBoundary>
    </OffscreenRenderer>
  ) : null;

  return { run, isExporting, status, drawing };
}
