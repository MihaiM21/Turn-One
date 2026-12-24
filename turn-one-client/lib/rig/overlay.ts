import { clamp } from "./math";
import type { Vec2 } from "./types";

const SVG = "http://www.w3.org/2000/svg";

/** Where a label goes for the point it names, and how strong it is. */
export interface LabelPlace {
  /** The point on screen. */
  point: Vec2;
  /** 0 to 1. */
  opacity: number;
  narrow: boolean;
  width: number;
  height: number;
}

/** Offsets are written for a screen this high and grow with it, like the drawing does. */
const DESIGN_HEIGHT = 860;

const offsetOf = (label: HTMLElement, k: number): Vec2 => {
  const [x, y] = (label.dataset.offset ?? "0,0").split(",").map(Number);
  return [(x || 0) * k, (y || 0) * k];
};

/**
 * Puts the labels of the drawing where their parts are, with a line from each part to its label.
 * Labels are ordinary elements inside the scene, `position: fixed`, with `data-part` or `data-sample`
 * and `data-offset="x,y"`.
 */
export function createLabels(lines: SVGSVGElement) {
  const drawn = new Map<HTMLElement, { group: SVGGElement; path: SVGPathElement; dot: SVGCircleElement }>();

  const lineOf = (label: HTMLElement) => {
    let line = drawn.get(label);
    if (!line) {
      const group = document.createElementNS(SVG, "g");
      const path = document.createElementNS(SVG, "path");
      const dot = document.createElementNS(SVG, "circle");
      dot.setAttribute("r", "3");
      group.append(path, dot);
      lines.append(group);
      line = { group, path, dot };
      drawn.set(label, line);
    }
    return line;
  };

  const show = (label: HTMLElement, opacity: number) => {
    label.style.opacity = opacity.toFixed(3);
    // A label nobody can see must not take focus or clicks.
    label.inert = opacity < 0.5;
  };

  return {
    /** A label with a line, beside its part. */
    attach(label: HTMLElement, { point: [x, y], opacity, narrow, width, height }: LabelPlace) {
      const inTour = label.dataset.tour !== undefined;
      const lit = label.getAttribute("aria-pressed") === "true";
      // On a phone twelve labels don't fit: only the lit one is shown.
      const strength = inTour && narrow && !lit ? 0 : opacity;
      show(label, strength);
      const { group, path, dot } = lineOf(label);
      group.style.opacity = (strength * (inTour && !lit ? 0.5 : 1)).toFixed(3);
      if (strength < 0.02) return;

      let [dx, dy] = offsetOf(label, narrow ? 0.5 : height / DESIGN_HEIGHT);
      if (inTour && narrow) [dx, dy] = [x > width / 2 ? -40 : 40, dy < 0 ? -70 : 70];

      const [w, h] = [label.offsetWidth, label.offsetHeight];
      const left = clamp(x + dx - (dx < 0 ? w : 0), 10, width - w - 24);
      const top = clamp(y + dy - h / 2, 76, height - h - 8);
      label.style.translate = `${left.toFixed(1)}px ${top.toFixed(1)}px`;
      const end = dx < 0 ? left + w : left;
      const middle = (top + h / 2).toFixed(1);
      path.setAttribute("d", `M${x.toFixed(1)} ${y.toFixed(1)}L${(end + (dx < 0 ? 14 : -14)).toFixed(1)} ${middle}H${end.toFixed(1)}`);
      dot.setAttribute("cx", x.toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
    },
    /** A bare label standing by a point of the lap. */
    place(label: HTMLElement, { point: [x, y], opacity, narrow, height }: LabelPlace) {
      show(label, opacity);
      if (opacity < 0.02) return;
      const [dx, dy] = offsetOf(label, narrow ? 0.55 : height / DESIGN_HEIGHT);
      label.style.translate = `${(x + dx - label.offsetWidth / 2).toFixed(1)}px ${(y + dy - label.offsetHeight / 2).toFixed(1)}px`;
    },
    hide(label: HTMLElement) {
      show(label, 0);
      const line = drawn.get(label);
      if (line) line.group.style.opacity = "0";
    },
    /** Forgets labels that left the page. */
    sweep() {
      for (const [label, { group }] of drawn) {
        if (label.isConnected) continue;
        group.remove();
        drawn.delete(label);
      }
    },
    dispose() {
      for (const { group } of drawn.values()) group.remove();
      drawn.clear();
    },
  };
}

/** Writes only when something changed, so the browser doesn't lay the page out again. */
export function setText(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text;
}
