"use client";

import { drawingClass, Panel, PanelNote } from "@/components/workbench/panel";
import { useSurface, write } from "@/components/workbench/surface";
import { PALETTE } from "@/lib/palette";
import { LIVE_PANELS } from "@/lib/workbench/levels";

import { useEveryMoment, useLive, useLiveStore } from "./use-live";

/** Braking and cornering in the last seconds, fading out behind the car. */
export function LiveGripPanel() {
  const store = useLiveStore();
  const isThere = useLive((l) => l.now === null || l.now.lateralG !== null);
  const { ref, redraw } = useSurface(({ context: c, width, height, family }) => {
    const { trail } = store.get();
    const k = Math.min((width - 24) / 3.7, (height - 36) / 3.5);
    const [cx, cy] = [width / 2, height / 2 - k * 0.15];
    c.clearRect(0, 0, width, height);
    c.lineWidth = 1;
    for (const g of [0.5, 1, 1.5]) {
      c.strokeStyle = g === 1.5 ? PALETTE.panelEdge : PALETTE.panelLine;
      c.beginPath();
      c.arc(cx, cy, g * k, 0, 7);
      c.stroke();
    }
    trail.forEach((t, i) => {
      const isNow = i === trail.length - 1;
      c.globalAlpha = isNow ? 1 : 0.1 + (i / trail.length) * 0.6;
      c.fillStyle = t.brake >= 5 ? PALETTE.brake : PALETTE.inkMid;
      c.beginPath();
      c.arc(cx + t.lateralG * k, cy - t.longitudinalG * k, isNow ? 6 : 1.8, 0, 7);
      c.fill();
    });
    c.globalAlpha = 1;
    const label = { colour: PALETTE.inkDim, size: 12, align: "center" as const };
    write({ context: c, family }, "Braking", cx, Math.min(height - 6, cy + 1.98 * k), label);
    write({ context: c, family }, "Accelerating", cx, Math.max(11, cy - 1.62 * k), label);
  });
  useEveryMoment(() => redraw(false));
  return (
    <Panel title={LIVE_PANELS.grip} drawing={isThere} className="flex-1">
      {isThere ? <canvas ref={ref} role="img" aria-label="Braking and cornering forces in the last twelve seconds" className={drawingClass} /> : <PanelNote>This sim doesn’t send the forces on the car.</PanelNote>}
    </Panel>
  );
}
