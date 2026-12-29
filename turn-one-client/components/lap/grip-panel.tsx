"use client";

import { BRAKING } from "@/lib/lap/corners";
import { valueAt } from "@/lib/lap/lap";
import { missing } from "@/lib/lap/words";
import { PALETTE } from "@/lib/palette";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { drawingClass, Panel, PanelNote } from "@/components/workbench/panel";
import { useSurface, write } from "@/components/workbench/surface";
import { useLapChange, useLapStore } from "./use-lap";

const FAINT = PALETTE.faint;

export function GripPanel({ className }: { className?: string }) {
  const { lap } = useLapStore();
  if (!lap.lacks.includes("forces")) return <GripCircle className={className} />;
  return (
    <Panel title={PANEL_NAMES.grip} className={className}>
      <PanelNote>{missing(lap, "forces")}</PanelNote>
    </Panel>
  );
}

/** Braking and cornering together: the closer the dots are to the edge, the more of the tyre is used. */
function GripCircle({ className }: { className?: string }) {
  const store = useLapStore();
  const { lap } = store;
  const { ref, redraw } = useSurface((s) => {
    const { context: c, width, height } = s;
    const state = store.get();
    const k = Math.min((width - 24) / 3.7, (height - 36) / 3.5);
    const [cx, cy] = [width / 2, height / 2 - k * 0.15];
    c.clearRect(0, 0, width, height);
    c.lineWidth = 1;
    for (const g of [0.5, 1, 1.5]) {
      c.strokeStyle = g === 1.5 ? PALETTE.panelEdge : PALETTE.panelLine;
      c.beginPath();
      c.arc(cx, cy, g * k, 0, 7);
      c.stroke();
      if (g > 0.5 && k > 46) write(s, `${g} g`, cx + g * k * 0.72 + 3, cy - g * k * 0.72, { colour: FAINT, size: 12 });
    }
    c.fillStyle = PALETTE.panelLine;
    c.fillRect(cx - 1.8 * k, cy, 3.6 * k, 1);
    c.fillRect(cx, cy - k, 1, 2.95 * k);

    const corner = lap.corners.find((q) => q.number === state.corner);
    for (let i = 0; i < lap.n; i++) {
      const metres = i * lap.stepM;
      const isIn = !corner || (metres >= corner.fromM && metres <= corner.toM);
      c.globalAlpha = isIn ? 0.75 : 0.16;
      c.fillStyle = lap.brake[i] >= BRAKING ? PALETTE.brake : PALETTE.inkMid;
      c.beginPath();
      c.arc(cx + lap.lateralG[i] * k, cy - lap.longitudinalG[i] * k, isIn && corner ? 2.6 : 1.7, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    c.strokeStyle = PALETTE.ink;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx + valueAt(lap, lap.lateralG, state.at) * k, cy - valueAt(lap, lap.longitudinalG, state.at) * k, 6, 0, 7);
    c.stroke();

    const label = { colour: PALETTE.inkDim, size: 12 };
    write(s, "Braking", cx, Math.min(height - 6, cy + 1.98 * k), { ...label, align: "center" });
    write(s, "Accelerating", cx, Math.max(11, cy - 1.62 * k), { ...label, align: "center" });
    if (k > 46) {
      write(s, "Left", Math.max(8, cx - 1.8 * k), cy - 5, label);
      write(s, "Right", Math.min(width - 8, cx + 1.8 * k), cy - 5, { ...label, align: "right" });
    }
  });
  useLapChange(store, (now, before) => {
    if (now.at !== before.at || now.corner !== before.corner) redraw(false);
  });
  const peak = Math.max(...lap.lateralG.map((g, i) => Math.hypot(g, lap.longitudinalG[i])));
  return (
    <Panel title={PANEL_NAMES.grip} drawing className={className}>
      <canvas ref={ref} role="img" aria-label={`Braking and cornering forces through the lap, up to ${peak.toFixed(1)} g`} className={drawingClass} />
    </Panel>
  );
}
