export interface TrackPoint {
  x: number;
  y: number;
}

/** Degrees between the ways it is tried. */
const STEP = 15;

/**
 * A circuit laid out to fill a box, with y down as a screen has it. The API gives y up, as a map: taking it as it
 * comes would draw the circuit mirrored. Turning it is safe, left stays left.
 */
export function layTrack(points: readonly TrackPoint[], width: number, height: number): TrackPoint[] {
  let best: { scale: number; turned: TrackPoint[]; minX: number; minY: number; w: number; h: number } | null = null;
  for (let deg = 0; deg < 180; deg += STEP) {
    const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    const turned = points.map(({ x, y: up }) => ({ x: x * cos + up * sin, y: x * sin - up * cos }));
    let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const p of turned) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const [w, h] = [maxX - minX, maxY - minY];
    const scale = Math.min(width / w, height / h);
    if (Number.isFinite(scale) && (!best || scale > best.scale * 1.001)) best = { scale, turned, minX, minY, w, h };
  }
  if (!best) return [];
  const { scale, turned, minX, minY, w, h } = best;
  const [left, top] = [(width - w * scale) / 2, (height - h * scale) / 2];
  return turned.map((p) => ({ x: left + (p.x - minX) * scale, y: top + (p.y - minY) * scale }));
}

/** A point turned by so many degrees around the middle, against the clock with y up. */
export function turnPoint({ x, y }: TrackPoint, degrees: number): TrackPoint {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** Two drivers of one team have one colour, so the second is drawn in white. */
export const pairColours = (first: string, second: string): [string, string] => [first, first.toLowerCase() === second.toLowerCase() ? "#f2efe8" : second];
