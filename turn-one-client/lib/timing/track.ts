/** Segment states that count as driven: a personal best or the best of all. */
const DONE = new Set([2049, 2051, 2052]);

type Segments = readonly { status: number }[] | undefined;

/** Where on the circuit a car is, as an index into its points, from the mini sectors it has completed. */
export function trackIndex(miniSectors: readonly number[] | undefined, points: number, ...sectors: Segments[]): number {
  // Without the circuit's own marks, sixty even steps.
  const marks = miniSectors?.length ? miniSectors : Array.from({ length: 60 }, (_, i) => Math.floor((i / 59) * (points - 1)));
  const done = sectors.reduce((n, s) => n + (s?.filter((x) => DONE.has(x.status)).length ?? 0), 0);
  if (done === 0) return 0;
  return done >= marks.length ? points - 1 : marks[done - 1];
}

/** Fits circuit coordinates (y up) into a drawing (y down), in the middle of it. */
export function fit(xs: readonly number[], ys: readonly number[], width: number, height: number, pad = 20) {
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [rangeX, rangeY] = [maxX - minX || 1, maxY - minY || 1];
  const scale = Math.min((width - pad * 2) / rangeX, (height - pad * 2) / rangeY);
  const left = pad + (width - pad * 2 - rangeX * scale) / 2;
  const top = pad + (height - pad * 2 - rangeY * scale) / 2;
  return (x: number, y: number) => ({ x: left + (x - minX) * scale, y: top + (maxY - y) * scale });
}
