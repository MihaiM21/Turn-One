"use client";

import { useMemo } from "react";

import type { DeltaLap, TraceLap } from "@/components/dashboard/simracing/charts/uplot";
import type { TrackMapV2Lap } from "@/components/dashboard/simracing/charts/track-map-v2";
import { toDistanceSeriesFromColumnar, lapColor, overlayDelta } from "@/lib/simracing/lap-telemetry";
import { channelArrays, distanceGrid } from "@/lib/simracing/overlay-series";
import type { SimPlotContext } from "@/lib/simracing/plot-catalog";
import type { CornerCompareDto, LapOverlayDto, MultiChannelChartData } from "@/lib/simracing/protocol";

/** The server's answer in the shapes the charts, the map and the tables draw. */
export function useSeries(overlay: LapOverlayDto | null, corners: CornerCompareDto | null, ordered: string[]) {
  return useMemo(() => {
    const colorOf = (lapId: string) => lapColor(Math.max(0, ordered.indexOf(lapId)));
    const x = overlay ? distanceGrid(overlay) : new Float32Array(0);
    const traceLaps: TraceLap[] = (overlay?.laps ?? []).map((lap) => ({
      id: lap.lapId,
      label: `Lap ${lap.lapNumber}`,
      color: colorOf(lap.lapId),
      channels: channelArrays(lap, overlay!.sampleCount),
      corners: lap.corners,
      dashed: lap.lapId === overlay!.refLapId,
      lapTimeMs: lap.lapTimeMs,
    }));
    const refEntry = overlay?.laps.find((l) => l.lapId === overlay.refLapId) ?? null;

    const deltas = overlay ? overlayDelta(overlay) : null;
    const deltaLaps: DeltaLap[] = (overlay?.laps ?? []).flatMap((lap, i) => {
      const ms = deltas?.ys[i];
      // The reference has no gap to itself.
      return ms ? [{ id: lap.lapId, label: `Lap ${lap.lapNumber}`, color: colorOf(lap.lapId), deltaS: Float32Array.from(ms, (v) => v / 1000) }] : [];
    });

    const mapLaps: TrackMapV2Lap[] = traceLaps.map(({ id, label, color, channels }, i) => ({
      id,
      label,
      color,
      x: channels.posX ?? null,
      y: channels.posY ?? null,
      stepM: overlay!.stepM,
      speed: channels.speed ?? null,
      gear: channels.gear ?? null,
      throttle: channels.throttle ?? null,
      brake: channels.brake ?? null,
      deltaS: deltaLaps.find((d) => d.id === id)?.deltaS ?? null,
      corners: overlay!.laps[i].corners,
    }));

    // For a session without positions: the older map draws the circuit from the heading.
    let fallback = null;
    if (overlay && refEntry) {
      const { samples } = toDistanceSeriesFromColumnar(
        { stepM: overlay.stepM, n: overlay.sampleCount, channels: channelArrays(refEntry, overlay.sampleCount) },
        { lapId: refEntry.lapId, trackProfileId: overlay.track?.id ?? null },
      );
      const raw: MultiChannelChartData = {
        channels: samples.some((s) => s.heading != null) ? ["heading"] : [],
        points: samples.map((s) => ({ timestamp: s.timestamp, values: { heading: s.heading ?? null } })),
      };
      fallback = { samples, raw };
    }

    const cornerLaps = (corners?.lapIds ?? []).map((id) => {
      const entry = overlay?.laps.find((l) => l.lapId === id);
      return { id, label: entry ? `Lap ${entry.lapNumber}` : id.slice(0, 6), color: colorOf(id) };
    });

    const plots: SimPlotContext | null = overlay
      ? {
          overlay,
          corners,
          refLapId: overlay.refLapId,
          colors: Object.fromEntries(overlay.laps.map((l) => [l.lapId, colorOf(l.lapId)])),
          labels: Object.fromEntries(overlay.laps.map((l) => [l.lapId, `Lap ${l.lapNumber}`])),
        }
      : null;

    return { overlay, x, colorOf, traceLaps, deltaLaps, mapLaps, refEntry, fallback, cornerLaps, plots };
  }, [overlay, corners, ordered]);
}

export type Series = ReturnType<typeof useSeries>;
