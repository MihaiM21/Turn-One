"use client";

import { useMemo } from "react";
import { deltaToColor } from "@/lib/color-scale";
import type { SimPlotContext } from "@/lib/simracing/plot-catalog";

/**
 * Lap × sector grid, coloured by each sector's delta to the best sector time recorded by any of
 * the selected laps — an adaptation of the F1 race-pace heatmap to a single driver's own laps.
 */
export function SectorHeatmapPlot({ ctx }: { ctx: SimPlotContext }) {
    const { overlay, colors, labels } = ctx;

    const { rows, sectorCount, bestPerSector, maxAbs } = useMemo(() => {
        const sectorCount = overlay.laps.reduce((n, l) => Math.max(n, l.sectorsMs.length), 0);
        const bestPerSector = Array.from({ length: sectorCount }, (_, i) => {
            const times = overlay.laps
                .map(l => l.sectorsMs[i])
                .filter((t): t is number => typeof t === "number" && t > 0);
            return times.length ? Math.min(...times) : null;
        });

        const rows = overlay.laps.map(lap => ({
            lapId: lap.lapId,
            lapNumber: lap.lapNumber,
            sectors: lap.sectorsMs,
        }));

        let maxAbs = 1;
        for (const row of rows) {
            row.sectors.forEach((s, i) => {
                const best = bestPerSector[i];
                if (typeof s === "number" && best != null) maxAbs = Math.max(maxAbs, Math.abs(s - best));
            });
        }

        return { rows, sectorCount, bestPerSector, maxAbs };
    }, [overlay]);

    if (!rows.length || !sectorCount) {
        return (
            <p className="text-ink-mid">No sector data for these laps</p>
        );
    }

    return (
        <div className="space-y-3">
            <div className="overflow-x-auto">
                <table className="w-full border-collapse font-figures">
                    <thead>
                        <tr className="text-ink-dim">
                            <th scope="col" className="pb-1.5 pr-3 text-left font-medium">
                                Lap
                            </th>
                            {Array.from({ length: sectorCount }, (_, i) => (
                                <th key={i} scope="col" className="pb-1.5 pl-3 text-right font-medium">
                                    S{i + 1}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr key={row.lapId} className="border-t border-panel-line">
                                <td className="whitespace-nowrap py-1.5 pr-3 font-semibold">
                                    <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: colors[row.lapId] }} />
                                    {labels[row.lapId] ?? `Lap ${row.lapNumber}`}
                                </td>
                                {Array.from({ length: sectorCount }, (_, i) => {
                                    const value = row.sectors[i];
                                    const best = bestPerSector[i];
                                    const isBest = typeof value === "number" && best != null && value === best;
                                    const bg =
                                        typeof value === "number" && best != null
                                            ? deltaToColor(value - best, maxAbs)
                                            : "transparent";
                                    return (
                                        <td
                                            key={i}
                                            className="py-1.5 pl-3 pr-1.5 text-right"
                                            style={{ backgroundColor: bg }}
                                        >
                                            {typeof value === "number" ? (value / 1000).toFixed(3) : "—"}
                                            {isBest ? <span className="ml-1">best</span> : null}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p className="text-ink-dim">Green is closest to the best sector among these laps, red is furthest from it.</p>
        </div>
    );
}
