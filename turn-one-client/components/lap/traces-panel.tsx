"use client";

import { useEffect, useRef } from "react";

import { CHANNELS, isThere, lackedBy } from "@/lib/lap/channels";
import { missing } from "@/lib/lap/words";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { drawingClass, Panel, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useSurface } from "@/components/workbench/surface";
import { useUnits } from "@/hooks/use-units";
import { drawTraceCursor, drawTraces, STRIP, traceAxis } from "./traces-drawing";
import { useLapChange, useLapState, useLapStore } from "./use-lap";

const AXES = [
  { value: "distance" as const, label: "Distance" },
  { value: "time" as const, label: "Lap time" },
];

/** Shorter drags are clicks. */
const DRAG_PX = 8;
const DRAG_M = 60;

/**
 * Every channel along the lap, by distance or by time. Moving over it moves the cursor everywhere, dragging zooms in, and a
 * corner in the strip on top goes to that corner. The transport bar does the same from the keyboard.
 */
export function TracesPanel({ className, onAxis }: { className?: string; onAxis?: (axis: "distance" | "time") => void }) {
  const store = useLapStore();
  const { lap } = store;
  const shown = useLapState((s) => s.channels);
  const isExpert = useLapState((s) => s.level === "expert");
  const along = useLapState((s) => s.axis);
  const { speed } = useUnits();
  const drag = useRef<[number, number] | null>(null);
  const still = useRef<HTMLCanvasElement | null>(null);

  const { ref, redraw, surface } = useSurface((s, changed) => {
    // The traces only change with the zoom; the cursor is drawn over a copy of them.
    const copy = (still.current ??= document.createElement("canvas"));
    if (changed) {
      drawTraces(s, lap, store.get(), speed);
      copy.width = s.canvas.width;
      copy.height = s.canvas.height;
      copy.getContext("2d")!.drawImage(s.canvas, 0, 0);
    }
    s.context.clearRect(0, 0, s.width, s.height);
    s.context.drawImage(copy, 0, 0, s.width, s.height);
    drawTraceCursor(s, lap, store.get(), drag.current, speed);
  });
  useLapChange(store, (now, before) => redraw(now.from !== before.from || now.to !== before.to || now.corner !== before.corner || now.channels !== before.channels || now.axis !== before.axis));

  useEffect(() => redraw(true), [speed, redraw]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Not passive: with a modifier the wheel zooms the lap instead of scrolling the page.
    const onWheel = (e: WheelEvent) => {
      const s = surface.current;
      if (!s || (!e.ctrlKey && !e.shiftKey)) return;
      e.preventDefault();
      const { from, to } = store.get();
      const under = traceAxis(s.width, lap, store.get()).metres(e.offsetX);
      const width = Math.max(160, Math.min(lap.endM, (to - from) * Math.exp((e.deltaY || e.deltaX) * 0.0014)));
      const start = Math.max(0, Math.min(lap.endM - width, under - ((under - from) / (to - from)) * width));
      store.set({ from: start, to: start + width });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [lap, ref, store, surface]);

  const position = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, axis: traceAxis(box.width, lap, store.get()) };
  };
  const inStrip = (y: number) => y > STRIP.top - 2 && y < STRIP.top + STRIP.height + 2;

  return (
    <Panel
      title={PANEL_NAMES.traces}
      drawing
      className={className}
      tools={
        <>
          {CHANNELS.filter((c) => (isExpert || c.unit !== "g") && (c.id !== "gap" || lap.refNumber !== null)).map((c) => {
            const lacked = lackedBy(lap, c.id);
            return (
              <button
                key={c.id}
                type="button"
                className={`${toolClass} disabled:line-through disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-ink-dim`}
                aria-pressed={shown.includes(c.id) && isThere(lap, c.id)}
                disabled={lacked !== null}
                title={lacked ? missing(lap, lacked) : undefined}
                onClick={() => store.toggleChannel(c.id)}
              >
                {c.short}
              </button>
            );
          })}
          {onAxis ? <Select label="Along" hideLabel compact value={along} options={AXES} onChange={onAxis} /> : null}
        </>
      }
    >
      <canvas
        ref={ref}
        role="img"
        aria-label={`Traces of lap ${lap.number}${lap.refNumber === null ? "" : ` against lap ${lap.refNumber}`}, by ${along === "time" ? "lap time" : "distance"}`}
        className={`${drawingClass} touch-pan-y`}
        onPointerDown={(e) => {
          const { x, y, axis } = position(e);
          if (inStrip(y)) {
            const metres = axis.metres(x);
            const corner = lap.corners.find((c) => metres >= c.fromM && metres <= c.toM);
            if (corner) store.pick(corner.number);
          } else if (e.pointerType === "touch") store.moveTo(axis.metres(x));
          else {
            drag.current = [x, x];
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          const { x, y, axis } = position(e);
          e.currentTarget.style.cursor = inStrip(y) ? "pointer" : "crosshair";
          if (drag.current) drag.current[1] = Math.max(axis.left, Math.min(axis.right, x));
          if (!store.get().playing) store.moveTo(axis.metres(x));
        }}
        onPointerUp={(e) => {
          if (!drag.current) return;
          const { axis } = position(e);
          const [a, b] = [...drag.current].sort((p, q) => p - q);
          drag.current = null;
          const [from, to] = [axis.metres(a), axis.metres(b)];
          if (b - a > DRAG_PX && to - from > DRAG_M) {
            store.set({ corner: 0 });
            store.zoom(from, to);
          } else redraw(false);
        }}
        onDoubleClick={() => {
          store.set({ corner: 0 });
          store.zoom(0, lap.endM);
        }}
      />
    </Panel>
  );
}
