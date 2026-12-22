import { clamp } from "./math";
import type { ShapeName } from "./dots";
import { isViewName, type ViewName } from "./views";

/** What a section can ask the instrument for: a view of the models, or a shape made of dots. */
export type SceneName = ViewName | Exclude<ShapeName, "car">;

const SHAPES: readonly string[] = ["lap", "wall", "led", "tower", "price", "year", "lights"] satisfies SceneName[];
export const isSceneName = (name: string | undefined): name is SceneName => !!name && (isViewName(name) || SHAPES.includes(name));

/** Top and bottom of a section, pixels from the top of the screen. */
export interface Span {
  top: number;
  bottom: number;
}

export interface Moment {
  /** Sections the picture is moving between; the same one when it stands still. */
  from: number;
  to: number;
  /** 0 to 1. */
  progress: number;
  /** Fades out where a plain part of the page is in front. */
  alpha: number;
}

/** Which two scenes are on screen for this scroll position, and how far it is from one to the other. */
export function momentAt(spans: Span[], screen: number): Moment {
  let to = 0;
  let progress = 1;
  let alpha = 0;
  spans.forEach(({ top, bottom }, i) => {
    const entered = i ? clamp((screen * 0.94 - top) / (screen * 0.78)) : 1;
    if (entered > 0) [to, progress] = [i, entered];
    alpha = Math.max(alpha, clamp((Math.min(screen, bottom) - Math.max(0, top)) / (screen * 0.34)));
  });
  let from = Math.max(0, to - 1);
  // With a plain part of the page in between there is nothing to move from.
  if (progress < 1 && spans.length && spans[to].top - spans[from].bottom > screen * 0.3) [from, progress] = [to, 1];
  if (progress >= 1) from = to;
  return { from, to, progress, alpha };
}
