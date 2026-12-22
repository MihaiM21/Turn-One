"use client";

import { useCallback, useEffect, useRef } from "react";

import type { TrackColour } from "@/lib/lap/store";
import type { LapPart } from "@/lib/lap/view";
import { missing } from "@/lib/lap/words";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { drawingClass, Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { useSurface, type Surface } from "@/components/workbench/surface";
import { useUnits } from "@/hooks/use-units";
import { withUnit } from "@/lib/units";
import { drawTrack, frameTrack, placeCornerLabels, trackUnder, type Camera, type CornerLabel } from "./track-drawing";
import { useLapChange, useLapState, useLapStore } from "./use-lap";

const COLOURS: { value: TrackColour; label: string; needs: LapPart[] }[] = [
  { value: "gap", label: "Time gap", needs: [] },
  { value: "speed", label: "Speed", needs: [] },
  { value: "pedals", label: "Pedals", needs: ["throttle", "brake"] },
  { value: "gear", label: "Gear", needs: ["gear"] },
];

/** The camera is on a spring, so it settles on a corner instead of stopping dead. */
const STIFFNESS = 62;
const DAMPING = 15;
const AXES = ["x", "y", "zoom"] as const;
const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface TrackPanelProps {
  className?: string;
  /** The car is somewhere on it right now: pointing at it doesn't move the car. */
  isLive?: boolean;
}

export function TrackPanel({ className, isLive = false }: TrackPanelProps) {
  const { lap } = useLapStore();
  if (!lap.lacks.includes("track")) return <TrackMap className={className} isLive={isLive} />;
  return (
    <Panel title={PANEL_NAMES.track} className={className}>
      <PanelNote>{missing(lap, "track")} Without it there is nothing to draw the circuit from.</PanelNote>
    </Panel>
  );
}

/** The circuit from above. In a picked corner, speed stands beside the track as a wall. */
function TrackMap({ className, isLive }: TrackPanelProps) {
  const store = useLapStore();
  const { lap } = store;
  const { speed } = useUnits();
  const colours = COLOURS.filter((c) => (c.value === "gap" ? lap.refNumber !== null : !c.needs.some((part) => lap.lacks.includes(part))));
  const colour = useLapState((s) => s.colour);
  const wall = useLapState((s) => s.wall);
  const picked = useLapState((s) => s.corner);
  const corner = lap.corners.find((c) => c.number === picked);

  const view = useRef({
    camera: null as Camera | null,
    speed: { x: 0, y: 0, zoom: 0 } as Camera,
    wall: 0,
    labels: [] as CornerLabel[],
    /** The visitor moved the map: leave it there until another corner is picked. */
    isFree: false,
    frame: 0,
  });
  const drag = useRef<{ x: number; y: number; moved: number } | null>(null);

  const draw = (s: Surface) => {
    const v = view.current;
    if (v.camera) drawTrack(s, lap, store.get(), v.camera, v.wall, v.labels);
  };
  const { ref, redraw, surface } = useSurface((s, changed) => {
    if (changed && !view.current.isFree) settle(s);
    draw(s);
  });

  /** Puts the camera where it should be, at once. */
  function settle(s: Surface) {
    const v = view.current;
    cancelAnimationFrame(v.frame);
    v.camera = frameTrack(lap, store.get(), s.width, s.height);
    v.speed = { x: 0, y: 0, zoom: 0 };
    v.wall = store.get().corner ? 1 : 0;
    v.labels = placeCornerLabels(s, lap, store.get(), v.camera);
  }

  /** Flies there. */
  function fly() {
    const s = surface.current;
    const v = view.current;
    if (!s || !v.camera) return;
    v.isFree = false;
    if (isCalm()) {
      settle(s);
      return draw(s);
    }
    cancelAnimationFrame(v.frame);
    const goal = frameTrack(lap, store.get(), s.width, s.height);
    const wallGoal = store.get().corner ? 1 : 0;
    v.labels = [];
    let last = 0;
    const frame = (now: number) => {
      const dt = last ? Math.min(0.12, (now - last) / 1000) : 0.016;
      last = now;
      const steps = Math.ceil(dt / 0.008);
      const h = dt / steps;
      let isMoving = false;
      for (const axis of AXES) {
        for (let i = 0; i < steps; i++) {
          v.speed[axis] += ((goal[axis] - v.camera![axis]) * STIFFNESS - v.speed[axis] * DAMPING) * h;
          v.camera![axis] += v.speed[axis] * h;
        }
        const enough = axis === "zoom" ? 0.0008 : 0.1;
        if (Math.abs(goal[axis] - v.camera![axis]) > enough || Math.abs(v.speed[axis]) > enough * 8) isMoving = true;
      }
      v.wall += (wallGoal - v.wall) * (1 - Math.exp(-dt * 7));
      if (Math.abs(wallGoal - v.wall) > 0.01) isMoving = true;
      if (isMoving) v.frame = requestAnimationFrame(frame);
      else settle(surface.current ?? s);
      draw(surface.current ?? s);
    };
    v.frame = requestAnimationFrame(frame);
  }

  useLapChange(store, (now, before) => {
    if (now.corner !== before.corner || now.wall !== before.wall) fly();
    else if (now.at !== before.at || now.ghost !== before.ghost || now.colour !== before.colour) redraw(false);
  });

  const relabel = useCallback(() => {
    const s = surface.current;
    const v = view.current;
    if (s && v.camera) v.labels = placeCornerLabels(s, lap, store.get(), v.camera);
  }, [lap, store, surface]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const v = view.current;
    const onWheel = (e: WheelEvent) => {
      const s = surface.current;
      if (!s || !v.camera || !e.ctrlKey) return;
      e.preventDefault();
      // Keep the point under the pointer where it is.
      const before = Math.exp(v.camera.zoom);
      const [px, py] = [e.offsetX - s.width / 2, e.offsetY - s.height / 2];
      const zoom = Math.max(-2, Math.min(2.2, v.camera.zoom - e.deltaY * 0.0014));
      const after = Math.exp(zoom);
      v.camera = { x: v.camera.x + px / before - px / after, y: v.camera.y + py / before - py / after, zoom };
      v.isFree = true;
      relabel();
      redraw(false);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(v.frame);
    };
  }, [redraw, ref, relabel, surface]);

  const under = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const { camera, labels } = view.current;
    const label = labels.find((l) => x > l.x && x < l.x + l.width && y > l.y && y < l.y + l.height);
    return { x, y, label, metres: camera ? trackUnder(lap, camera, box.width, box.height, x, y) : null };
  };

  return (
    <Panel
      title={PANEL_NAMES.track}
      drawing
      className={className}
      tools={
        <>
          <Select label="Colour" hideLabel compact value={colour} options={colours} onChange={(value) => store.set({ colour: value })} />
          {isLive ? null : (
            <button type="button" className={toolClass} aria-pressed={wall} onClick={() => store.set({ wall: !wall })}>
              Speed wall
            </button>
          )}
          <button
            type="button"
            className={toolClass}
            onClick={() => {
              if (picked) store.pick(picked);
              else fly();
            }}
          >
            Fit
          </button>
        </>
      }
    >
      <canvas
        ref={ref}
        role="img"
        aria-label={`Map of the circuit, coloured by ${colour === "gap" ? "where the lap lost and gained time" : colour}`}
        className={`${drawingClass} touch-pan-y`}
        onPointerDown={(e) => {
          const { x, y } = under(e);
          drag.current = { x, y, moved: 0 };
          if (e.pointerType !== "touch") e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const { x, y, label, metres } = under(e);
          const d = drag.current;
          const v = view.current;
          if (d && e.pointerType !== "touch" && v.camera) {
            d.moved += Math.abs(x - d.x) + Math.abs(y - d.y);
            if (d.moved > 5) {
              const k = Math.exp(v.camera.zoom);
              cancelAnimationFrame(v.frame);
              v.camera = { ...v.camera, x: v.camera.x - (x - d.x) / k, y: v.camera.y - (y - d.y) / k };
              v.isFree = true;
              relabel();
              redraw(false);
            }
            d.x = x;
            d.y = y;
            return;
          }
          e.currentTarget.style.cursor = label && !isLive ? "pointer" : "grab";
          if (isLive) return;
          if (metres !== null && !store.get().playing) store.moveTo(metres);
        }}
        onPointerUp={(e) => {
          const { label, metres } = under(e);
          const wasClick = drag.current && drag.current.moved < 6;
          drag.current = null;
          if (!wasClick || isLive) return;
          const target = label?.number ?? lap.corners.find((c) => metres !== null && metres >= c.fromM && metres <= c.toM)?.number;
          if (target) store.pick(target);
        }}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={fly}
      />
      {corner ? (
        <p className="pointer-events-none absolute left-3 top-0 font-figures leading-snug">
          <b className="font-semibold">{corner.name} slowest point</b>
          <br />
          {withUnit(speed, corner.minSpeed)} this lap
          {lap.refNumber === null ? null : (
            <>
              <br />
              <span className="text-best-text">
                {withUnit(speed, corner.refMinSpeed)} {lap.isRefBest ? "your best" : lap.refName}
              </span>
            </>
          )}
        </p>
      ) : null}
    </Panel>
  );
}
