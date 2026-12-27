"use client";

import { drawingClass, Panel } from "@/components/workbench/panel";
import { useSurface, write } from "@/components/workbench/surface";
import { useUnits } from "@/hooks/use-units";
import { TRAIL_S, type Trail } from "@/lib/live/follow";
import { PALETTE } from "@/lib/palette";
import { inUnit } from "@/lib/units";
import { LIVE_PANELS } from "@/lib/workbench/levels";

import { useEveryMoment, useLiveStore } from "./use-live";

const LEFT = 12;
const RIGHT = 60;
/** The top of the speed scale; most cars stay under it, and it grows for the ones that don't, km/h. */
const TOP_SPEED = 290;

/** What your feet and the car did in the last seconds. */
export function InputsPanel() {
  const store = useLiveStore();
  const { speed } = useUnits();
  const { ref, redraw } = useSurface(({ context: c, width, height, family }) => {
    const { trail, now } = store.get();
    c.clearRect(0, 0, width, height);
    const text = { context: c, family };
    const end = trail[trail.length - 1]?.atS ?? 0;
    const x = (atS: number) => width - RIGHT - ((end - atS) / TRAIL_S) * (width - RIGHT - LEFT);
    const middle = height * 0.5;
    c.fillStyle = PALETTE.panelLine;
    for (let s = 0; s <= TRAIL_S; s += 4) c.fillRect(Math.round(x(end - s)), 0, 1, height);

    const top = Math.max(TOP_SPEED, ...trail.map((t) => t.speed));
    c.save();
    c.beginPath();
    c.rect(LEFT - 4, 0, width - RIGHT - LEFT + 5, height);
    c.clip();
    c.lineJoin = "round";
    c.lineWidth = 2;
    const line = (read: (t: Trail) => number, high: number, from: number, to: number, colour: string) => {
      c.strokeStyle = colour;
      c.beginPath();
      trail.forEach((t, i) => (i ? c.lineTo : c.moveTo).call(c, x(t.atS), to - (read(t) / high) * (to - from)));
      c.stroke();
    };
    line((t) => t.speed, top, 24, middle - 6, PALETTE.ink);
    line((t) => t.throttle, 100, middle + 26, height - 10, PALETTE.inkMid);
    line((t) => t.brake, 100, middle + 26, height - 10, PALETTE.brake);
    c.restore();

    const label = { colour: PALETTE.inkDim, size: 13 };
    write(text, `Speed, ${speed.name}`, LEFT, 15, label);
    write(text, "Throttle and brake, %", LEFT, middle + 14, label);
    if (!now) return;
    const figure = { size: 15, weight: 600, align: "right" as const };
    write(text, inUnit(speed, now.speed), width - 10, 34, { ...figure, colour: PALETTE.ink, size: 24 });
    write(text, String(Math.round(now.throttle)), width - 10, middle + 38, { ...figure, colour: PALETTE.inkMid });
    write(text, String(Math.round(now.brake)), width - 10, middle + 58, { ...figure, colour: PALETTE.brake });
  });
  useEveryMoment(() => redraw(false));
  return (
    <Panel title={LIVE_PANELS.inputs} drawing className="flex-1">
      <canvas ref={ref} role="img" aria-label="Speed, throttle and brake over the last twelve seconds" className={drawingClass} />
    </Panel>
  );
}
