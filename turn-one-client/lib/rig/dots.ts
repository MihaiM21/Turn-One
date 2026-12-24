import { UNIT, type ModelMesh } from "./codec";
import { LAP } from "@/lib/lap/sample";
import { clamp, seededRandom } from "./math";
import { MODELS } from "./models.gen";
import type { Vec3 } from "./types";

/**
 * Shapes made of dots. Every shape has the same number of them, so each dot can fly from its place in
 * one shape to its place in the next.
 */
export type ShapeName = "car" | "lap" | "wall" | "led" | "tower" | "price" | "year" | "lights";

/** x, y, z, a number the shader reads (see KIND), red, green, blue, size. */
type Dot = readonly [number, number, number, number, number, number, number, number];

/** What the shader does with a shape's fourth number. */
export const KIND = { plain: 0, lap: 2, wall: 3, lights: 5 } as const;

export interface Shape {
  positions: Float32Array;
  colours: Float32Array;
  kind: number;
  /** Set when `colours` changed and has to be sent to the graphics card again. */
  changed: boolean;
}

function toShape(count: number, dots: Dot[], kind: number): Shape & { slots: number[]; order: number[] } {
  // Left to right, so neighbours stay neighbours while they fly.
  const order = dots.map((_, i) => i).sort((a, b) => dots[a][0] - dots[b][0]);
  const positions = new Float32Array(count * 4);
  const colours = new Float32Array(count * 4);
  const slots: number[] = [];
  let previous = -1;
  for (let i = 0; i < count; i++) {
    const rank = Math.min(order.length - 1, Math.floor((i * order.length) / count));
    const dot = dots[order[rank]];
    const first = rank !== previous;
    previous = rank;
    positions.set([dot[0], dot[1], dot[2], dot[3]], i * 4);
    // Spare dots share a place with a visible one and stay invisible.
    colours.set([dot[4], dot[5], dot[6], first ? dot[7] : 0], i * 4);
    if (first) slots[order[rank]] = i;
  }
  return { positions, colours, kind, changed: false, slots, order };
}

/* ---------- the lap ---------- */

const xs = LAP.x;
const ys = LAP.y;
const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
const MAP_SCALE = 4.7 / (x1 - x0);
/** The lap in the dots' own units, y up. */
export const TRACK_X = xs.map((x) => (x - (x0 + x1) / 2) * MAP_SCALE);
export const TRACK_Y = ys.map((y) => -(y - (y0 + y1) / 2) * MAP_SCALE);

/** Red where time is being lost, green where it is won back, grey in between; stronger the faster it goes. */
function gapColour(i: number): Vec3 {
  const [a, b] = [Math.max(0, i - 6), Math.min(LAP.n - 1, i + 6)];
  const rate = ((LAP.delta[b] - LAP.delta[a]) / (b - a)) * 100;
  const strength = clamp(0.62 + Math.abs(rate) * 0.16);
  if (rate > 0.25) return [0.96 * strength, 0.13 * strength, 0.2 * strength];
  if (rate < -0.25) return [0.05 * strength, 0.85 * strength, 0.28 * strength];
  return [0.62, 0.62, 0.62];
}

/** A sparse board of dots with the track lit on it. */
function lapShape(count: number): Shape {
  const gap = 0.052;
  const reach = 10 * gap;
  const halfX = 2.35 + reach;
  const halfY = ((y1 - y0) * MAP_SCALE) / 2 + reach;
  const dots: Dot[] = [];
  for (let y = -halfY; y <= halfY; y += gap) {
    for (let x = -halfX; x <= halfX; x += gap) {
      let nearest = Infinity;
      let sample = 0;
      for (let i = 0; i < LAP.n; i++) {
        const d = (TRACK_X[i] - x) ** 2 + (TRACK_Y[i] - y) ** 2;
        if (d < nearest) [nearest, sample] = [d, i];
      }
      const distance = Math.sqrt(nearest);
      if (distance > reach) continue;
      if (distance < gap * 0.74) dots.push([x, y, 0, sample / LAP.n, ...gapColour(sample), 0.044]);
      else {
        const v = 0.085 * (1 - distance / reach);
        dots.push([x, y, 0, -1, v, v, v, 0.04]);
      }
    }
  }
  return toShape(count, dots, KIND.lap);
}

/** Speed standing on the track as a wall: white is this lap, purple the best one. */
function wallShape(count: number): Shape {
  const height = 0.0034;
  const dots: Dot[] = [];
  const between = (a: number[], i: number, f: number) => a[i] + (a[(i + 1) % LAP.n] - a[i]) * f;
  for (let i = 0; i < LAP.n; i++) {
    const slower = LAP.speed[i] < LAP.refSpeed[i] - 2;
    const colour: Vec3 = slower ? [0.86, 0.05, 0.16] : [0.34, 0.34, 0.34];
    const top = LAP.speed[i] * height;
    for (let h = 0.04; h < top - 0.02; h += 0.042) {
      const k = 0.45 + (0.55 * h) / top;
      dots.push([TRACK_X[i], TRACK_Y[i], h, i / LAP.n, colour[0] * k, colour[1] * k, colour[2] * k, 0.0165]);
    }
    for (let q = 0; q < 4; q++) {
      const f = q / 4;
      const [x, y] = [between(TRACK_X, i, f), between(TRACK_Y, i, f)];
      dots.push([x, y, between(LAP.speed, i, f) * height, i / LAP.n, 0.97, 0.97, 0.97, 0.024]);
      if (Math.abs(LAP.speed[i] - LAP.refSpeed[i]) > 1.5) {
        dots.push([x, y, between(LAP.refSpeed, i, f) * height, i / LAP.n, 0.72, 0.32, 1, 0.024]);
      }
      if (q % 2 === 0) dots.push([x, y, 0, i / LAP.n, ...gapColour(i), 0.03]);
    }
  }
  return toShape(count, dots, KIND.wall);
}

/* ---------- boards: anything painted on a small canvas, as lit dots ---------- */

type Paint = (context: CanvasRenderingContext2D, columns: number, rows: number) => void;
export interface Board extends Shape {
  paint: (paint: Paint) => void;
}

function boardShape(count: number, columns: number, rows: number, gap: number, dim: number): Board {
  const dots: Dot[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      dots.push([(x - (columns - 1) / 2) * gap, ((rows - 1) / 2 - y) * gap, 0, -1, dim, dim, dim, gap * 0.6]);
    }
  }
  const shape = toShape(count, dots, KIND.plain);
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const board: Board = {
    ...shape,
    paint: (paint) => {
      context.clearRect(0, 0, columns, rows);
      paint(context, columns, rows);
      const { data } = context.getImageData(0, 0, columns, rows);
      for (let i = 0; i < dots.length; i++) {
        const isLit = data[i * 4 + 3] / 255 > 0.42;
        board.colours.set(
          isLit ? [data[i * 4] / 255, data[i * 4 + 1] / 255, data[i * 4 + 2] / 255, gap * 0.86] : [dim, dim, dim, gap * 0.6],
          shape.slots[i] * 4,
        );
      }
      board.changed = true;
    },
  };
  return board;
}

export function write(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  colour: string,
  align: CanvasTextAlign = "left",
  weight = 700,
) {
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-barlow-condensed") || "sans-serif";
  context.font = `${weight} ${size}px ${family}, sans-serif`;
  context.textAlign = align;
  context.textBaseline = "alphabetic";
  context.fillStyle = colour;
  context.fillText(text, x, y);
}

/* ---------- start lights ---------- */

function lightsShape(count: number): Shape {
  const gap = 0.047;
  const dots: Dot[] = [];
  for (let unit = 0; unit < 5; unit++) {
    const centre = (unit - 2) * 0.98;
    for (let row = -18; row <= 18; row++) {
      for (let column = -8; column <= 8; column++) {
        const [x, y] = [column * gap, row * gap];
        const outside = Math.hypot(Math.max(0, Math.abs(x) - 0.26), Math.max(0, Math.abs(y) - 0.72));
        if (outside > 0.14) continue;
        const lamp = Math.min(Math.hypot(x, y - 9 * gap), Math.hypot(x, y + 9 * gap));
        dots.push(lamp < 0.302 ? [centre + x, y, 0, unit, 0.2, 0.03, 0.05, 0.034] : [centre + x, y, 0, -1, 0.09, 0.09, 0.09, 0.026]);
      }
    }
  }
  for (let x = -2.6; x <= 2.6; x += gap) for (const y of [0.98, 1.03]) dots.push([x, y, 0, -1, 0.24, 0.24, 0.24, 0.026]);
  return toShape(count, dots, KIND.lights);
}

/** Points spread over the car's surface, so the drawing can come apart into the same dots. */
function carShape(count: number, { vertices, indices }: ModelMesh): Shape {
  const { scale, centre } = MODELS.car;
  const random = seededRandom(5);
  const corner = (index: number): Vec3 => {
    const k = indices[index] * 4;
    return [
      (vertices[k] / UNIT) * scale + centre[0],
      (vertices[k + 1] / UNIT) * scale + centre[1],
      (vertices[k + 2] / UNIT) * scale + centre[2],
    ];
  };
  const dots: Dot[] = [];
  while (dots.length < count) {
    const triangle = Math.floor((random() * indices.length) / 3) * 3;
    const [a, b, c] = [corner(triangle), corner(triangle + 1), corner(triangle + 2)];
    let [u, v] = [random(), random()];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const at = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * u + (c[i] - a[i]) * v;
    const brightness = 0.32 + random() * 0.5;
    dots.push([at(0), at(1), at(2), -1, brightness, brightness, brightness, 0.0135]);
  }
  return toShape(count, dots, KIND.plain);
}

export interface BoardShapes {
  led: Board;
  tower: Board;
  price: Board;
  year: Board;
}

const BOARDS: Record<keyof BoardShapes, [columns: number, rows: number, gap: number, dim: number]> = {
  led: [104, 44, 0.046, 0.075],
  tower: [196, 84, 0.0252, 0.075],
  price: [92, 60, 0.05, 0.07],
  year: [116, 50, 0.044, 0.07],
};

const isBoard = (name: ShapeName): name is keyof BoardShapes => name in BOARDS;

export function buildShape(name: ShapeName, count: number, car: ModelMesh | undefined): Shape | null {
  if (isBoard(name)) return boardShape(count, ...BOARDS[name]);
  if (name === "car") return car ? carShape(count, car) : null;
  if (name === "lap") return lapShape(count);
  if (name === "wall") return wallShape(count);
  return lightsShape(count);
}
