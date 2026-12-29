"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { format } from "date-fns";
import { useRef, useState, type Ref } from "react";
import { toast } from "sonner";

import { useShell } from "@/components/shell/shell-context";
import { Logo } from "@/components/site-v2/logo";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { exportChartAsBlob, sanitizeFilenamePart, triggerDownload } from "@/lib/export/chart-exporter";
import { OUTPUT_SIZES } from "@/lib/export/output-sizes";
import { formatLapTime } from "@/lib/lap/format";
import { PALETTE } from "@/lib/palette";
import { consistency, sectorMatrix } from "@/lib/simracing/analysis";
import type { SimLap, SimSession, SimSessionSummary } from "@/lib/simracing/api";
import { carName, sessionKind } from "@/lib/simracing/names";
import type { OutputSizeKey } from "@/types/export-types";

const SHAPES: { key: OutputSizeKey; name: string }[] = [
  { key: "ig_square", name: "Square" },
  { key: "story", name: "Story" },
  { key: "x_landscape", name: "Wide" },
  { key: "hires", name: "Wide, large" },
];
/** What the preview has to fit in. */
const ROOM = { width: 340, height: 360 };

interface PictureProps {
  session: SimSession;
  summary: SimSessionSummary | null;
  laps: SimLap[];
}

interface SharePictureProps extends PictureProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** A session as a picture, to post somewhere. What you see is what gets saved. */
export function SharePicture({ isOpen, onOpenChange, ...of }: SharePictureProps) {
  const { layers } = useShell();
  const [shape, setShape] = useState<OutputSizeKey>("ig_square");
  const [isSaving, setSaving] = useState(false);
  const picture = useRef<HTMLDivElement>(null);
  const size = OUTPUT_SIZES[shape];
  const scale = Math.min(ROOM.width / size.width, ROOM.height / size.height);

  async function save() {
    if (!picture.current) return;
    setSaving(true);
    try {
      const { session } = of;
      const blob = await exportChartAsBlob({ node: picture.current, size, branding: "none", background: BACKGROUND, chartTitle: session.track });
      const day = format(new Date(session.startedAt), "yyyy-MM-dd");
      triggerDownload(blob, `turnone_${sanitizeFilenamePart(session.track || "session")}_${day}_${size.width}x${size.height}.png`);
      onOpenChange(false);
    } catch {
      toast.error("The picture couldn’t be made. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal container={layers}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-24px)] w-[min(420px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-card bg-panel-raised p-5 text-sm text-ink shadow-[0_24px_80px_#000] outline-none"
        >
          <Dialog.Title className="text-title font-semibold">Save as a picture</Dialog.Title>
          <Choices isAnswer label="Shape" className="mt-3 px-0">
            {SHAPES.map(({ key, name }) => (
              <Choice key={key} isOn={key === shape} onClick={() => setShape(key)} name={name} />
            ))}
          </Choices>
          <div className="grid h-[360px] place-items-center">
            <div className="overflow-hidden ring-1 ring-panel-edge" style={{ width: size.width * scale, height: size.height * scale }}>
              <div className="origin-top-left" style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}>
                <Picture ref={picture} width={size.width} height={size.height} {...of} />
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-end gap-2">
            <span className="mr-auto font-figures text-ink-dim">
              {size.width} × {size.height}
            </span>
            <Dialog.Close className={buttonClass}>Close</Dialog.Close>
            <button type="button" onClick={() => void save()} disabled={isSaving} className={mainButtonClass}>
              {isSaving ? "Saving…" : "Save it"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const BACKGROUND = "#000000";
const DISPLAY = "var(--font-barlow-condensed), sans-serif";
const FIGURES = "var(--font-barlow-semi), sans-serif";

/** Sized in pixels: it is turned into an image, not laid out for a screen. */
function Picture({ session, summary, laps, width, height, ref }: PictureProps & { width: number; height: number; ref: Ref<HTMLDivElement> }) {
  const isWide = width > height;
  const isTall = height / width > 1.5;
  const unit = width / (isWide ? 1600 : 1080);
  const px = (n: number) => `${Math.round(n * unit)}px`;

  const sectors = sectorMatrix(laps);
  const varyMs = summary?.consistencyStdDevMs ?? consistency(laps).stdDevMs;
  const bestMs = summary?.bestLapMs ?? sectors.bestLapMs ?? session.bestLapMs;
  const idealMs = summary?.theoreticalBestMs ?? sectors.theoreticalBestMs;
  const figures = [
    { name: "Valid laps", value: laps.length ? `${laps.filter((l) => l.isValid).length} of ${laps.length}` : null },
    { name: "Best sectors together", value: idealMs ? formatLapTime(idealMs) : null },
    { name: "Laps vary by", value: varyMs == null ? null : `${(varyMs / 1000).toFixed(2)} s` },
  ].filter((f) => f.value);
  const bySector = sectors.bestSectors.map((ms, i) => ({ name: `Sector ${i + 1}`, value: ms ? (ms / 1000).toFixed(3) : null })).filter((f) => f.value);
  const rows = isTall ? [figures, bySector] : [figures];

  const label = { fontSize: px(26), fontWeight: 500, color: PALETTE.inkDim, lineHeight: 1.2 };
  return (
    <div
      ref={ref}
      style={{ width, height, padding: px(isWide ? 70 : 76), background: BACKGROUND, color: PALETTE.ink, display: "flex", flexDirection: "column", fontFamily: "var(--font-barlow), sans-serif" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ height: px(58) }}>
          <Logo className="h-full w-auto" />
        </span>
        <span style={label}>{format(new Date(session.startedAt), "d MMMM yyyy")}</span>
      </div>

      <div style={{ margin: "auto 0" }}>
        <p style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: px(isTall ? 132 : 112), lineHeight: 0.95, textTransform: "uppercase", color: PALETTE.bone, textWrap: "balance" }}>
          {session.track || "One session"}
        </p>
        <p style={{ fontSize: px(34), fontWeight: 500, lineHeight: 1.25, color: PALETTE.inkMid, marginTop: px(18) }}>
          {[carName(session.carModel), session.driverName, sessionKind(session)].filter(Boolean).join(", ")}
        </p>
        <p style={{ ...label, marginTop: px(isTall ? 120 : 54) }}>Best lap</p>
        <p style={{ fontFamily: FIGURES, fontWeight: 700, fontSize: px(isTall ? 208 : 176), lineHeight: 1, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums", color: PALETTE.bestText }}>
          {bestMs ? formatLapTime(bestMs) : "No time"}
        </p>
      </div>

      {rows.map((row, i) =>
        row.length ? (
          <div key={i} style={{ display: "flex", borderTop: `${px(2)} solid ${PALETTE.panelActive}`, padding: `${px(28)} 0` }}>
            {row.map(({ name, value }) => (
              <div key={name} style={{ flex: 1 }}>
                <p style={label}>{name}</p>
                <p style={{ fontFamily: FIGURES, fontWeight: 600, fontSize: px(46), lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}>{value}</p>
              </div>
            ))}
          </div>
        ) : null,
      )}
      <p style={{ ...label, color: PALETTE.inkMid, borderTop: `${px(2)} solid ${PALETTE.panelActive}`, paddingTop: px(28) }}>turnonehub.com</p>
    </div>
  );
}
