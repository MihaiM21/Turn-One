import { sanitizeFilenamePart } from "@/lib/export/chart-exporter";

interface Named {
  event: string;
  session: string;
  plot: string;
  /** Named in the file when the plot is of two drivers. */
  pair?: [string, string];
  size: string;
}

export function exportFilename({ event, session, plot, pair, size }: Named): string {
  const drivers = pair ? `_${sanitizeFilenamePart(pair[0])}_vs_${sanitizeFilenamePart(pair[1])}` : "";
  return `${sanitizeFilenamePart(event || "f1")}_${sanitizeFilenamePart(session)}_${sanitizeFilenamePart(plot)}${drivers}_${size}.png`;
}

export const zipName = (event: string, session: string) => `${sanitizeFilenamePart(event || "f1")}_${sanitizeFilenamePart(session)}_export.zip`;

const counted = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;

export const imagesLine = (charts: number, sizes: number) => `${counted(charts, "chart")} × ${counted(sizes, "size")} = ${counted(charts * sizes, "image")}`;

export function exportedLine(images: number, skipped: number): string {
  const done = images === 1 ? "Downloaded 1 image." : `Downloaded ${images} images in a zip.`;
  return skipped ? `${done} ${counted(skipped, "chart")} had no data and ${skipped === 1 ? "was" : "were"} left out.` : done;
}
