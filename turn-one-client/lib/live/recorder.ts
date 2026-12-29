import type { Live, Measure } from "./follow";

interface Point {
  m: number;
  s: number;
}

export interface RecordedLap extends Measure {
  timeMs: number;
}

const STEP_M = 10;
/** A lap whose first moment is later or further than this wasn't seen from the line. */
const FROM_LINE = { s: 1.5, m: 150 };
/** Laps kept until the server says what they were. */
const WAITING = 3;

/**
 * Keeps the quickest valid lap out of what goes by. For somewhere that only gets the live feed and may not ask
 * the server for laps, like an overlay.
 */
export function createRecorder() {
  let current: { lap: number; points: Point[] } | null = null;
  let finished = new Map<number, Point[]>();
  let best: RecordedLap | null = null;
  return {
    take({ now, atM }: Pick<Live, "now" | "atM">): void {
      if (!now) return;
      const last = current?.points[current.points.length - 1];
      if (!current || now.lap !== current.lap || (last && now.timeS < last.s - 1)) {
        if (current && now.lap === current.lap + 1) {
          finished.set(current.lap, current.points);
          for (const lap of [...finished.keys()].slice(0, -WAITING)) finished.delete(lap);
        }
        current = { lap: now.lap, points: [] };
      }
      const before = current.points[current.points.length - 1];
      if (atM !== null && (!before || (atM > before.m && now.timeS > before.s))) current.points.push({ m: atM, s: now.timeS });
    },
    /** What the server says about a finished lap. Gives it back when it is the new best one. */
    done(lap: number, timeMs: number | null, isValid: boolean): RecordedLap | null {
      const points = finished.get(lap);
      finished.delete(lap);
      if (!points?.length || !timeMs || !isValid || (best && best.timeMs <= timeMs)) return null;
      const [first, last] = [points[0], points[points.length - 1]];
      if (first.s > FROM_LINE.s || first.m > FROM_LINE.m || last.s < timeMs / 1000 - 1) return null;
      best = { view: everyTenMetres(points), timeMs };
      return best;
    },
    /** Another track or another car: nothing from before counts. */
    forget(): void {
      [current, finished, best] = [null, new Map(), null];
    },
  };
}

function everyTenMetres(points: Point[]): Measure["view"] {
  const lengthM = points[points.length - 1].m;
  const n = Math.floor(lengthM / STEP_M) + 1;
  let at = 0;
  const time = Array.from({ length: n }, (_, i) => {
    const m = i * STEP_M;
    while (at < points.length - 1 && points[at].m < m) at++;
    const [a, b] = [points[at - 1] ?? { m: 0, s: 0 }, points[at]];
    return b.m > a.m ? a.s + ((m - a.m) / (b.m - a.m)) * (b.s - a.s) : b.s;
  });
  return { n, stepM: STEP_M, lengthM, time };
}
