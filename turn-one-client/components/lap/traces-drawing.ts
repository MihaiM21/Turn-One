import { channelsIn, isThere, type Channel, type ChannelId } from "@/lib/lap/channels";
import { LEVEL_S } from "@/lib/lap/corners";
import { formatLapTime, formatMetres, formatSigned, groupThousands } from "@/lib/lap/format";
import { metresAt, valueAt } from "@/lib/lap/lap";
import type { LapState } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { PALETTE } from "@/lib/palette";
import { inUnit, type Unit } from "@/lib/units";

import { write, type Surface } from "@/components/workbench/surface";

/** The ruler, then the strip of corners, then the traces. */
export const STRIP = { top: 24, height: 22 };
const TOP = 50;
const LEFT = 40;
const RIGHT = 58;

const LINE = PALETTE.inkMid;
const FAINT = PALETTE.faint;

export interface TraceRow {
  channel: Channel;
  top: number;
  height: number;
}

/** Turns metres into pixels and back for the stretch on screen. Everything else keeps counting in metres, also when it runs along time. */
export function traceAxis(width: number, lap: LapView, { from, to, axis }: Pick<LapState, "from" | "to" | "axis">) {
  const [left, right] = [LEFT, width - RIGHT];
  const isTime = axis === "time";
  const along = isTime ? (metres: number) => valueAt(lap, lap.time, metres) : (metres: number) => metres;
  const [start, end] = [along(from), along(to)];
  return {
    left,
    right,
    start,
    end,
    /** Pixels for metres, and for a value of the axis itself. */
    x: (metres: number) => left + ((along(metres) - start) / (end - start)) * (right - left),
    place: (value: number) => left + ((value - start) / (end - start)) * (right - left),
    metres: (x: number) => {
      const value = start + ((Math.max(left, Math.min(right, x)) - left) / (right - left)) * (end - start);
      return isTime ? metresAt(lap, value) : value;
    },
  };
}

const RULER = {
  distance: { steps: [50, 100, 200, 500, 1000], write: (v: number, isFirst: boolean) => (isFirst ? formatMetres(v) : groupThousands(v)) },
  time: { steps: [1, 2, 5, 10, 20, 30, 60], write: (v: number) => formatLapTime(v * 1000, 0) },
};

export function traceRows(height: number, lap: LapView, shown: readonly ChannelId[], speed: Unit): TraceRow[] {
  const channels = channelsIn(speed).filter((c) => shown.includes(c.id) && isThere(lap, c.id));
  const total = channels.reduce((sum, c) => sum + c.weight, 0) || 1;
  let top = TOP;
  return channels.map((channel) => {
    const row = { channel, top, height: ((height - TOP - 4) * channel.weight) / total };
    top += row.height;
    return row;
  });
}

const rowY = (row: TraceRow, low: number, high: number) => (value: number) =>
  row.top + row.height - 3 - ((value - low) / (high - low)) * (row.height - 6);

const cornerColour = (lossS: number) => (lossS > LEVEL_S ? PALETTE.lost : lossS < -LEVEL_S ? PALETTE.gained : PALETTE.panelStrong);

/** Everything except the cursor. */
export function drawTraces(s: Surface, lap: LapView, state: LapState, speed: Unit) {
  const { context: c, width, height } = s;
  const axis = traceAxis(width, lap, state);
  const { x, left, right } = axis;
  const first = Math.max(0, Math.floor(state.from / lap.stepM) - 1);
  const last = Math.min(lap.n - 1, Math.ceil(state.to / lap.stepM) + 1);
  c.clearRect(0, 0, width, height);

  const ruler = RULER[state.axis];
  const span = axis.end - axis.start;
  const step = ruler.steps.find((v) => (v / span) * (right - left) > 64) ?? ruler.steps[ruler.steps.length - 1];
  const start = Math.ceil(axis.start / step) * step;
  for (let v = start; v <= axis.end; v += step) {
    c.fillStyle = PALETTE.panelEdge;
    c.fillRect(axis.place(v), 14, 1, 6);
    write(s, ruler.write(v, v === start), axis.place(v), 11, { colour: PALETTE.inkDim, size: 12, align: v === 0 ? "left" : "center" });
  }

  c.save();
  c.beginPath();
  c.rect(left, 0, right - left, height);
  c.clip();
  for (const corner of lap.corners) {
    const [a, b] = [x(corner.fromM), x(corner.toM)];
    if (b < left || a > right) continue;
    const picked = state.corner === corner.number;
    c.fillStyle = cornerColour(corner.lossS);
    // A band behind the traces, stronger where more time went.
    c.globalAlpha = state.corner ? (picked ? 0.1 : 0.05) : Math.min(0.22, 0.05 + Math.abs(corner.lossS) * 0.15);
    c.fillRect(a, TOP, b - a, height - TOP);
    c.globalAlpha = picked ? 0.75 : Math.abs(corner.lossS) > LEVEL_S ? 0.5 : 0.3;
    c.fillRect(a + 0.5, STRIP.top, Math.max(2, b - a - 1), STRIP.height);
    c.globalAlpha = 1;
    const [visibleA, visibleB] = [Math.max(a, left), Math.min(b, right)];
    const room = visibleB - visibleA;
    if (room > 18) {
      write(s, room > 66 && lap.refNumber !== null ? `${corner.name}  ${formatSigned(corner.lossS)}` : corner.name, (visibleA + visibleB) / 2, 39.5, {
        colour: PALETTE.ink,
        weight: 600,
        align: "center",
      });
    }
  }
  lap.sectorsM.forEach((m, i) => {
    c.strokeStyle = PALETTE.panelStrong;
    c.setLineDash([3, 4]);
    c.beginPath();
    c.moveTo(x(m), 22);
    c.lineTo(x(m), height);
    c.stroke();
    c.setLineDash([]);
    write(s, `Sector ${i + 2}`, x(m) + 5, TOP + 16, { colour: FAINT, size: 12 });
  });
  c.restore();

  for (const row of traceRows(height, lap, state.channels, speed)) {
    const { channel, top } = row;
    const { low, high, rules } = channel.scale(lap);
    const y = rowY(row, low, high);
    c.fillStyle = PALETTE.panelLine;
    c.fillRect(0, top, width, 1);
    for (const rule of rules) {
      const at = Math.round(y(rule.at));
      if (at < top + 7 || at > top + row.height - 3) continue;
      c.fillStyle = channel.id === "gap" && rule.at === 0 ? PALETTE.panelStrong : PALETTE.panelLine;
      c.fillRect(left, at, right - left, 1);
      write(s, rule.label, left - 7, at + 4, { colour: FAINT, size: 12, align: "right" });
    }

    c.save();
    c.beginPath();
    c.rect(left, top, right - left, row.height);
    c.clip();
    c.lineJoin = "round";
    const line = (values: number[], colour: string, thickness: number, include?: (i: number) => boolean) => {
      c.strokeStyle = colour;
      c.lineWidth = thickness;
      c.beginPath();
      for (let i = first + 1; i <= last; i++) {
        if (include && !include(i)) continue;
        if (include || i === first + 1) c.moveTo(x((i - 1) * lap.stepM), y(values[i - 1]));
        c.lineTo(x(i * lap.stepM), y(values[i]));
      }
      c.stroke();
    };
    const area = (values: number[], colour: string, opacity: number) => {
      c.fillStyle = colour;
      c.globalAlpha = opacity;
      c.beginPath();
      c.moveTo(x(first * lap.stepM), y(0));
      for (let i = first; i <= last; i++) c.lineTo(x(i * lap.stepM), y(values[i]));
      c.lineTo(x(last * lap.stepM), y(0));
      c.fill();
      c.globalAlpha = 1;
    };

    const values = channel.values(lap);
    if (channel.id === "speed") {
      if (lap.refNumber !== null) {
        speedDifference(c, lap, first, last, x, y);
        line(lap.refSpeed, PALETTE.best, 1.5);
      }
      line(values, PALETTE.ink, 1.8);
    } else if (channel.id === "gap") {
      area(values, PALETTE.panelStrong, 0.16);
      line(values, PALETTE.ink, 1.8);
      line(values, PALETTE.lost, 2.4, (i) => lap.trend[i] > 0);
      line(values, PALETTE.gained, 2.4, (i) => lap.trend[i] < 0);
    } else if (channel.id === "brake") {
      area(values, PALETTE.brake, 0.3);
      line(values, PALETTE.brake, 1.4);
    } else {
      if (channel.id === "throttle") area(values, PALETTE.inkMid, 0.2);
      line(values, LINE, 1.4);
    }
    c.restore();

    const label = channel.unit ? `${channel.name}, ${channel.unit}` : channel.name;
    c.font = `500 13px ${s.family}`;
    c.fillStyle = `${PALETTE.background}cc`;
    c.fillRect(left + 1, top + 2, c.measureText(label).width + 11, 19);
    write(s, label, left + 7, top + 16, { colour: PALETTE.inkDim });
  }
}

/** Fills between the two speeds: red where this lap is slower, green where it is faster. */
function speedDifference(
  c: CanvasRenderingContext2D,
  lap: LapView,
  first: number,
  last: number,
  x: (m: number) => number,
  y: (v: number) => number,
) {
  for (const side of [1, -1]) {
    c.fillStyle = side > 0 ? PALETTE.lost : PALETTE.gained;
    c.globalAlpha = side > 0 ? 0.6 : 0.4;
    c.beginPath();
    for (let i = Math.max(1, first); i <= last; i++) {
      const [before, now] = [lap.refSpeed[i - 1] - lap.speed[i - 1], lap.refSpeed[i] - lap.speed[i]];
      if (before * side <= 0.8 && now * side <= 0.8) continue;
      const [a, b] = [x((i - 1) * lap.stepM), x(i * lap.stepM)];
      c.moveTo(a, y(lap.speed[i - 1]));
      c.lineTo(b, y(lap.speed[i]));
      c.lineTo(b, y(side * now > 0 ? lap.refSpeed[i] : lap.speed[i]));
      c.lineTo(a, y(side * before > 0 ? lap.refSpeed[i - 1] : lap.speed[i - 1]));
    }
    c.fill();
    c.globalAlpha = 1;
  }
}

/** The cursor, what every trace reads under it, and the stretch being dragged over. */
export function drawTraceCursor(s: Surface, lap: LapView, state: LapState, drag: [number, number] | null, speed: Unit) {
  const { context: c, width, height } = s;
  const { x, left, right } = traceAxis(width, lap, state);
  const isCompared = lap.refNumber !== null;
  const at = x(state.at);

  if (drag && Math.abs(drag[1] - drag[0]) > 4) {
    c.fillStyle = "#ffffff26";
    c.fillRect(Math.min(...drag), TOP, Math.abs(drag[1] - drag[0]), height - TOP);
  }
  if (state.playing && isCompared) {
    // Where the best lap was at this moment.
    const other = x(metresAt(lap, valueAt(lap, lap.time, state.at), lap.refTime));
    if (other >= left && other <= right) {
      c.fillStyle = PALETTE.best;
      c.fillRect(other, TOP - 4, 1.5, height);
    }
  }
  const isVisible = at >= left - 1 && at <= right + 1;
  if (isVisible) {
    c.fillStyle = PALETTE.ink;
    c.fillRect(at - 0.5, 20, 1, height);
    const text = state.axis === "time" ? formatLapTime(valueAt(lap, lap.time, state.at) * 1000, 2) : formatMetres(state.at);
    c.font = `600 12px ${s.family}`;
    const box = c.measureText(text).width + 10;
    const boxX = Math.max(left, Math.min(right - box, at - box / 2));
    c.fillStyle = PALETTE.background;
    c.fillRect(boxX - 9, 0, box + 18, 20);
    c.fillStyle = PALETTE.ink;
    c.fillRect(boxX, 1, box, 17);
    write(s, text, boxX + 5, 13.5, { colour: "#000", size: 12, weight: 600 });
  }

  for (const row of traceRows(height, lap, state.channels, speed)) {
    const isSpeed = row.channel.id === "speed";
    write(s, row.channel.read(lap, state.at), width - 10, row.top + (isSpeed ? 24 : 18), {
      colour: PALETTE.ink,
      size: isSpeed ? 22 : 15,
      weight: 600,
      align: "right",
    });
    if (!isSpeed) continue;
    if (isCompared) write(s, inUnit(speed, valueAt(lap, lap.refSpeed, state.at)), width - 10, row.top + 44, {
      colour: PALETTE.bestText,
      size: 16,
      weight: 600,
      align: "right",
    });
    if (!isVisible) continue;
    const { low, high } = row.channel.scale(lap);
    for (const [values, colour] of [...(isCompared ? [[lap.refSpeed, PALETTE.best] as const] : []), [lap.speed, PALETTE.ink] as const]) {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(at, rowY(row, low, high)(valueAt(lap, values, state.at)), 3.4, 0, 7);
      c.fill();
    }
  }
}
