"use client"

import { useState } from "react"

import { toolClass } from "@/components/workbench/panel"
import { Select } from "@/components/workbench/select"
import { usePlan } from "@/hooks/use-plan"
import type { BrandingMode } from "@/lib/export/chart-exporter"
import { sanitizeFilenamePart, triggerDownload } from "@/lib/export/chart-exporter"
import { CREATOR_SIZES, OUTPUT_SIZES } from "@/lib/export/output-sizes"
import { buildGeneratorPrefillUrl, buildPlotSummary, buildPlotTitle } from "@/lib/plots/plot-share"
import type { PlotDefinition, PlotFetchContext } from "@/lib/plots/types"
import { SITE_CONFIG } from "@/lib/seo"
import type { OutputSize, OutputSizeKey } from "@/types/export-types"
import type { AdvancedPlotSettings } from "@/types/plot-types"

interface ShareControlsProps {
  def: PlotDefinition
  ctx: PlotFetchContext
  settings: AdvancedPlotSettings
  captureAt: (
    def: PlotDefinition,
    data: unknown,
    ctx: PlotFetchContext,
    settings: AdvancedPlotSettings,
    size: OutputSize,
    branding: BrandingMode
  ) => Promise<Blob>
  data: unknown
  /** What stopped the download, to be said in the panel. */
  onProblem: (problem: string | null) => void
}

/**
 * Download a PNG and share to X, in the chart panel's bar; shown only for plots flagged `shareable`.
 * There is no permanent /plot/[slug] link (removed); sharing points at the generator, prefilled with
 * this plot type, instead of a saved result. Watermark-free export is a soft, client-side gate — the
 * server never enforces it since there's no server-rendered copy of the chart anymore.
 */
export function ShareControls({ def, ctx, settings, captureAt, data, onProblem }: ShareControlsProps) {
  const [exporting, setExporting] = useState(false)
  const [presetKey, setPresetKey] = useState<OutputSizeKey>("social")
  const { watermarkFree, isCreator } = usePlan()

  const download = async () => {
    const size = OUTPUT_SIZES[isCreator ? presetKey : "social"]

    // 3840x2160 RGBA is ~33MB uncompressed — comfortable on desktop, risks
    // OOMing a mobile Safari tab, so it isn't tried there.
    if (size.transparent && window.innerWidth < 1024) {
      onProblem("The 4K picture needs a larger screen. Make it on a computer.")
      return
    }

    onProblem(null)
    setExporting(true)
    try {
      const branding: BrandingMode = size.transparent ? "corner" : watermarkFree ? "none" : "corner"
      const blob = await captureAt(def, data, ctx, settings, size, branding)
      triggerDownload(blob, `turnone_${sanitizeFilenamePart(def.key)}_${size.key}.png`)
    } catch {
      onProblem("The picture wasn’t made. Try again in a moment.")
    } finally {
      setExporting(false)
    }
  }

  const shareToX = () => {
    const text = `${buildPlotTitle(def, ctx)} — ${buildPlotSummary(def, ctx)}`
    const link = `${SITE_CONFIG.url}${buildGeneratorPrefillUrl(def.key)}?utm_source=x&utm_medium=social&utm_campaign=plot-share`
    const intentUrl = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}`
    window.open(intentUrl, "_blank", "noopener,noreferrer")
  }

  return (
    <>
      {isCreator ? (
        <Select
          label="Size"
          hideLabel
          compact
          value={presetKey}
          options={CREATOR_SIZES.map((key) => ({ value: key, label: OUTPUT_SIZES[key].label }))}
          onChange={setPresetKey}
        />
      ) : null}
      <button type="button" disabled={exporting} onClick={download} className={toolClass}>
        {exporting ? "Making the picture …" : "Download"}
      </button>
      <button type="button" onClick={shareToX} className={toolClass}>
        Share on X
      </button>
    </>
  )
}
