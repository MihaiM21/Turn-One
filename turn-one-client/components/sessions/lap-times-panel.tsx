"use client";

import { useEffect, useMemo } from "react";

import { Panel, PanelNote, drawingClass } from "@/components/workbench/panel";
import { useSurface, write } from "@/components/workbench/surface";
import { formatLapTime } from "@/lib/lap/format";
import { lapTimes, timeRules } from "@/lib/lap/lap-times";
import type { LapRow } from "@/lib/lap/view";
import { PALETTE } from "@/lib/palette";
import { LAPS_PANELS } from "@/lib/workbench/levels";

const LEFT = 64;
const FOOT = 28;

interface LapTimesPanelProps {
  rows: LapRow[];
  /** Whose laps, such as "Paul Ricard". */
  name: string;
  onRead?: (lap: number) => void;
}

/** How the laps of a session went, one after the other, quicker ones higher up. The table beside it has the same in figures. */
export function LapTimesPanel({ rows, name, onRead }: LapTimesPanelProps) {
  const times = useMemo(() => lapTimes(rows), [rows]);
  return (
    <Panel title={LAPS_PANELS.times} drawing={times !== null} className="flex-1" tools={<span className="truncate pr-1.5 text-fine text-ink-dim">{name}</span>}>
      {times ? <Chart times={times} read={rows.find((r) => r.isShown)?.number} name={name} onRead={onRead} /> : <PanelNote>No timed laps here yet.</PanelNote>}
    </Panel>
  );
}

interface ChartProps extends Omit<LapTimesPanelProps, "rows"> {
  times: NonNullable<ReturnType<typeof lapTimes>>;
  read?: number;
}

function Chart({ times, read, name, onRead }: ChartProps) {
  const { laps, low, high } = times;
  const { ref, redraw } = useSurface(({ context: c, width, height, family }) => {
    c.clearRect(0, 0, width, height);
    const text = { context: c, family };
    const y = (ms: number) => 16 + ((ms - low) / (high - low)) * (height - 16 - FOOT);
    const x = (i: number) => LEFT + ((i + 0.5) * (width - LEFT - 14)) / laps.length;
    for (const ms of timeRules(low, high)) {
      const at = Math.round(y(ms));
      c.fillStyle = PALETTE.panelLine;
      c.fillRect(LEFT - 6, at, width - LEFT, 1);
      write(text, formatLapTime(ms, 1), LEFT - 12, at + 4, { colour: PALETTE.inkDim, size: 12, align: "right" });
    }
    const place = (i: number) => [x(i), laps[i].isOff ? height - FOOT : y(laps[i].timeMs)] as const;
    c.strokeStyle = PALETTE.panelStrong;
    c.lineWidth = 1.5;
    c.beginPath();
    let isDown = false;
    laps.forEach((lap, i) => {
      // A slow lap breaks the line: it says nothing about the ones around it.
      if (lap.isOff) return void (isDown = false);
      if (isDown) c.lineTo(...place(i));
      else c.moveTo(...place(i));
      isDown = true;
    });
    c.stroke();
    // Every number while there is room for it, then every fifth.
    const every = laps.length * 22 > width - LEFT ? 5 : 1;
    laps.forEach((lap, i) => {
      const [px, py] = place(i);
      c.beginPath();
      c.arc(px, py, lap.number === read ? 6 : 4.5, 0, 7);
      if (lap.isValid && !lap.isOff) {
        c.fillStyle = lap.isBest ? PALETTE.best : PALETTE.ink;
        c.fill();
      } else {
        c.fillStyle = PALETTE.background;
        c.fill();
        c.strokeStyle = PALETTE.inkDim;
        c.lineWidth = 1.5;
        c.stroke();
      }
      if (lap.number % every === 0 || every === 1) {
        write(text, String(lap.number), px, height - 9, { colour: lap.number === read ? PALETTE.ink : PALETTE.inkDim, size: 12, align: "center" });
      }
    });
  });
  useEffect(() => redraw(true), [times, read, redraw]);

  const under = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return laps[Math.floor(((e.clientX - box.left - LEFT) / (box.width - LEFT - 14)) * laps.length)];
  };

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={`Times of ${laps.length} laps${name ? ` at ${name}` : ""}, from ${formatLapTime(Math.min(...laps.map((l) => l.timeMs)))}`}
      className={drawingClass}
      onClick={(e) => {
        const lap = under(e);
        if (lap) onRead?.(lap.number);
      }}
      onMouseMove={(e) => {
        const lap = under(e);
        e.currentTarget.style.cursor = lap && onRead ? "pointer" : "default";
        e.currentTarget.title = lap ? `Lap ${lap.number}, ${formatLapTime(lap.timeMs)}${lap.isValid ? "" : ", not valid"}` : "";
      }}
    />
  );
}
