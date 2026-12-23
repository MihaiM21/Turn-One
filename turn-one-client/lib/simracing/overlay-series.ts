import type { LapOverlayDto, LapOverlayEntryDto } from "@/lib/simracing/protocol";

/** One lap's channels as the arrays the charts draw, NaN where there is no sample. */
export function channelArrays(lap: LapOverlayEntryDto, samples: number): Record<string, Float32Array> {
  const out: Record<string, Float32Array> = {};
  for (const [key, values] of Object.entries(lap.channels)) {
    out[key] = Float32Array.from({ length: samples }, (_, i) => values[i] ?? NaN);
  }
  return out;
}

export function distanceGrid({ sampleCount, stepM }: Pick<LapOverlayDto, "sampleCount" | "stepM">): Float32Array {
  return Float32Array.from({ length: sampleCount }, (_, i) => i * stepM);
}
