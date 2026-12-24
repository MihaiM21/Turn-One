import type { DrivenLap } from "@/lib/lap/lap";
import type { Vec2, Vec3 } from "./types";

/** Smooth curve through a closed list of points. */
function spline(values: number[], f: number): number {
  const n = values.length;
  const i = Math.floor(f);
  const t = f - i;
  const at = (k: number) => values[(((i + k) % n) + n) % n];
  const [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}

const direction = (a: Vec2, b: Vec2): Vec2 => {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
};

/** Floats per corner of a line: start, end, which end and side, brightness. */
export const ROAD_STRIDE = 9;
const CORNERS: Vec2[] = [
  [0, -1],
  [0, 1],
  [1, 1],
  [0, -1],
  [1, 1],
  [1, -1],
];

const BEHIND_M = 70;
const AHEAD_M = 330;
const PIECE_M = 6;
/** The car sits still at x = -1.6; the road moves under it. */
const CAR_X = -1.6;

/**
 * The real track around the car as line segments: white lines, kerbs, and a low barrier each side.
 * `near` fades the right-hand side out for shots taken from there.
 */
export function roadLines(lap: DrivenLap, distanceM: number, strength: number, near: number): Float32Array {
  const point = (metres: number): Vec2 => [
    spline(lap.x, metres / lap.stepM) * lap.metresPerUnit,
    -spline(lap.y, metres / lap.stepM) * lap.metresPerUnit,
  ];
  const origin = point(distanceM);
  const heading = direction(origin, point(distanceM + PIECE_M));

  /** `side` metres left of the centre line, seen from the car. */
  const place = (metres: number, side: number, z = 0): Vec3 => {
    const p = point(metres);
    const t = direction(p, point(metres + 3));
    const x = p[0] - t[1] * side - origin[0];
    const y = p[1] + t[0] * side - origin[1];
    return [x * heading[0] + y * heading[1] + CAR_X, -x * heading[1] + y * heading[0], z];
  };

  const out: number[] = [];
  const line = (a: Vec3, b: Vec3, brightness: number) => {
    for (const [end, side] of CORNERS) out.push(...a, ...b, end, side, brightness * strength);
  };

  const right = 1 - near;
  let previous: Vec3[] | null = null;
  for (let m = Math.floor((distanceM - BEHIND_M) / PIECE_M) * PIECE_M; m < distanceM + AHEAD_M; m += PIECE_M) {
    const edges = [place(m, 6.4), place(m, -6.4), place(m, 11, 1.05), place(m, -11, 1.05)];
    if (previous) edges.forEach((edge, i) => line(previous![i], edge, (i < 2 ? 1 : 0.5) * (i % 2 ? right : 1)));
    const piece = Math.round(m / PIECE_M);
    if (piece % 4 === 0) {
      line(place(m, 11), edges[2], 0.45);
      line(place(m, -11), edges[3], 0.45 * right);
    }
    if (piece % 2 === 0) {
      line(place(m, 7.3), place(m, 8.6), 0.6);
      line(place(m, -7.3), place(m, -8.6), 0.6 * right);
    }
    previous = edges;
  }
  return new Float32Array(out);
}
