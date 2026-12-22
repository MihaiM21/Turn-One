"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import type { LapState, LapStore } from "@/lib/lap/store";

/** A canvas ready to draw on, in CSS pixels. */
export interface Surface {
  context: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  ratio: number;
  /** The page's narrow figures font. */
  family: string;
}

export function write(
  { context, family }: Pick<Surface, "context" | "family">,
  text: string,
  x: number,
  y: number,
  { colour, size = 13, weight = 500, align = "left" }: { colour: string; size?: number; weight?: number; align?: CanvasTextAlign },
) {
  context.font = `${weight} ${size}px ${family}`;
  context.fillStyle = colour;
  context.textAlign = align;
  context.fillText(text, x, y);
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * A canvas that fills its parent and stays sharp. `draw` runs with `changed` true when everything has to be
 * drawn again, and false when only the cursor moved.
 */
export function useSurface(draw: (surface: Surface, changed: boolean) => void) {
  const ref = useRef<HTMLCanvasElement>(null);
  const surface = useRef<Surface | null>(null);
  const latest = useRef(draw);
  useIsomorphicLayoutEffect(() => {
    latest.current = draw;
  });

  const redraw = useCallback((changed: boolean) => {
    const s = surface.current;
    if (s && s.width > 0 && s.height > 0) latest.current(s, changed);
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const fit = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const [width, height] = [canvas.clientWidth, canvas.clientHeight];
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      surface.current = { context, canvas, width, height, ratio, family: getComputedStyle(canvas).fontFamily };
      redraw(true);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    let gone = false;
    document.fonts?.ready.then(() => !gone && fit());
    return () => {
      gone = true;
      observer.disconnect();
      surface.current = null;
    };
  }, [redraw]);

  return { ref, redraw, surface };
}

/** Runs on every change of the lap's state, outside React: cursors move many times a second. */
export function useLapChange(store: LapStore, onChange: (now: LapState, before: LapState) => void) {
  const latest = useRef(onChange);
  useIsomorphicLayoutEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => store.subscribe((before) => latest.current(store.get(), before)), [store]);
}
