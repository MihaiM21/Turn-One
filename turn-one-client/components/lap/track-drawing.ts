import { BRAKING, costlyFrom, FULL_THROTTLE } from "@/lib/lap/corners";
import { formatSigned } from "@/lib/lap/format";
import { metresAt, valueAt } from "@/lib/lap/lap";
import type { LapState } from "@/lib/lap/store";
import type { LapView } from "@/lib/lap/view";
import { PALETTE } from "@/lib/palette";

import { write, type Surface } from "@/components/workbench/surface";

/** Middle of the picture in map units, and pixels per map unit as a logarithm so zooming feels even. */
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

type Point = readonly [number, number];
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CornerLabel extends Box {
  number: number;
}

const FAINT = PALETTE.faint;
/** Height of the speed wall, map units for each km/h, and where it starts beside the track. */
const WALL_UNITS = 0.3;
const WALL_FOOT = 8;
const ROAD_M = 12;

const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const wallTop = (lap: LapView, speed: number[], i: number): Point => {
  const reach = WALL_FOOT + speed[i] * WALL_UNITS;
  return [lap.x[i] + lap.outward.x[i] * reach, lap.y[i] + lap.outward.y[i] * reach];
};

const cornerSamples = (lap: LapView, number: number): Point | null => {
  const corner = lap.corners.find((c) => c.number === number);
  if (!corner) return null;
  return [Math.max(0, Math.round((corner.fromM - 60) / lap.stepM)), Math.min(lap.n - 1, Math.round((corner.toM + 40) / lap.stepM))];
};

/** The camera that shows the whole lap, or the picked corner with its wall. */
export function frameTrack(lap: LapView, { corner, wall }: LapState, width: number, height: number): Camera {
  const picked = cornerSamples(lap, corner);
  const points: Point[] = [];
  if (picked) {
    for (let i = picked[0]; i <= picked[1]; i++) {
      points.push([lap.x[i], lap.y[i]]);
      if (wall) points.push(wallTop(lap, lap.speed, i), wallTop(lap, lap.refSpeed, i));
    }
  } else for (let i = 0; i < lap.n; i++) points.push([lap.x[i], lap.y[i]]);
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = picked ? { top: height < 230 ? 30 : 50, right: 30, bottom: 30, left: 30 } : { top: 40, right: 52, bottom: 40, left: 44 };
  const k = Math.max(
    0.05,
    Math.min((width - room.left - room.right) / (right - left), (height - room.top - room.bottom) / (bottom - top), picked ? 3.4 : 9),
  );
  return {
    x: (left + right) / 2 - (room.left - room.right) / 2 / k,
    y: (top + bottom) / 2 - (room.top - room.bottom) / 2 / k,
    zoom: Math.log(k),
  };
}

export const toScreen = (camera: Camera, width: number, height: number) => {
  const k = Math.exp(camera.zoom);
  return {
    k,
    x: (v: number) => (v - camera.x) * k + width / 2,
    y: (v: number) => (v - camera.y) * k + height / 2,
    toMap: (px: number, py: number): Point => [(px - width / 2) / k + camera.x, (py - height / 2) / k + camera.y],
  };
};

/** Finds each corner's name a place next to its corner that touches neither the track nor another name. */
export function placeCornerLabels(s: Surface, lap: LapView, state: LapState, camera: Camera): CornerLabel[] {
  const { context: c, width, height, family } = s;
  const view = toScreen(camera, width, height);
  const track: Point[] = [];
  for (let i = 0; i < lap.n; i += 2) track.push([view.x(lap.x[i]), view.y(lap.y[i])]);
  const apexes = lap.corners.map((q) => {
    const i = Math.round(q.apexM / lap.stepM);
    return { number: q.number, x: view.x(lap.x[i]), y: view.y(lap.y[i]) };
  });
  const placed: CornerLabel[] = [];
  const costlyS = costlyFrom(lap.corners);
  // The costly corners choose first: their labels are longer and matter more.
  for (const corner of [...lap.corners].sort((a, b) => b.lossS - a.lossS)) {
    const costly = corner.lossS > costlyS;
    if (!costly && width < 300) continue;
    const i = Math.round(corner.apexM / lap.stepM);
    const [px, py] = [view.x(lap.x[i]), view.y(lap.y[i])];
    if (px < 0 || px > width || py < 0 || py > height) continue;
    c.font = `600 ${costly ? 16 : 14}px ${family}`;
    const text = costly && !state.corner ? `${corner.name} ${formatSigned(corner.lossS)}` : corner.name;
    const box = { width: c.measureText(text).width + 4, height: 18 };
    let best: { cost: number; at: Box } | null = null;
    for (const reach of [16, 26, 38, 54]) {
      for (let turn = 0; turn < 16; turn++) {
        const [dx, dy] = [Math.cos((turn * Math.PI) / 8), Math.sin((turn * Math.PI) / 8)];
        const at = {
          x: px + dx * reach + (dx < -0.3 ? -box.width : dx > 0.3 ? 0 : -box.width / 2),
          y: py + dy * reach - box.height / 2,
          ...box,
        };
        if (at.x < 4 || at.y < 2 || at.x + at.width > width - 4 || at.y + at.height > height - 24) continue;
        const outside = dx * lap.outward.x[i] + dy * lap.outward.y[i];
        let cost = reach + (1 - outside) * 10;
        for (const [tx, ty] of track) if (tx > at.x - 5 && tx < at.x + at.width + 5 && ty > at.y - 4 && ty < at.y + at.height + 4) cost += 14;
        for (const other of placed) if (overlap(at, other)) cost += 400;
        // A name closer to another corner than to its own would be read as that one's.
        const gapTo = (qx: number, qy: number) =>
          Math.hypot(Math.max(at.x - qx, 0, qx - at.x - at.width), Math.max(at.y - qy, 0, qy - at.y - at.height));
        const own = gapTo(px, py);
        for (const q of apexes) if (q.number !== corner.number && gapTo(q.x, q.y) < own) cost += 90;
        if (!best || cost < best.cost) best = { cost, at };
      }
    }
    if (best && best.cost < 400) placed.push({ number: corner.number, ...best.at });
  }
  return placed;
}

function trackColour(lap: LapView, mode: LapState["colour"], i: number, thickness: number): [colour: string, width: number] {
  const grey = (v: number) => `rgb(${v},${v},${v})`;
  if (mode === "gap") {
    const trend = lap.trend[i];
    // Thicker where more time goes. In quarter steps, so the line isn't cut into hundreds of pieces.
    const wide = (from: number, by: number, most: number) => Math.round(Math.min(most, from + lap.trendRate[i] * by) * 4) / 4;
    if (trend > 0) return [PALETTE.lost, wide(3.6, 1.35, 9.5) * thickness];
    if (trend < 0) return [PALETTE.gained, wide(3.2, 0.9, 6) * thickness];
    return [PALETTE.ink, 2.4 * thickness];
  }
  if (mode === "speed") {
    const share = Math.max(0, Math.min(1, (lap.speed[i] - 45) / 240));
    return [grey(Math.round(70 + share * 185)), 4.5 * thickness];
  }
  if (mode === "gear") return [grey(60 + lap.gear[i] * 24), 4.5 * thickness];
  if (lap.brake[i] >= BRAKING) return [PALETTE.brake, 4.5 * thickness];
  return [lap.throttle[i] >= FULL_THROTTLE ? PALETTE.ink : lap.throttle[i] < BRAKING ? PALETTE.panelStrong : PALETTE.inkDim, 4.5 * thickness];
}

/** `wall` is how far the speed wall has faded in, 0 to 1. */
export function drawTrack(s: Surface, lap: LapView, state: LapState, camera: Camera, wall: number, labels: CornerLabel[]) {
  const { context: c, width, height } = s;
  const { k, x, y } = toScreen(camera, width, height);
  const thickness = Math.max(0.75, Math.min(2.3, Math.sqrt(k / 0.5)));
  const { n, stepM } = lap;
  c.clearRect(0, 0, width, height);
  c.lineJoin = c.lineCap = "round";

  c.strokeStyle = PALETTE.panelLine;
  c.lineWidth = Math.max(7.2 * thickness, (ROAD_M / lap.metresPerUnit) * k);
  c.beginPath();
  for (let i = 0; i < n; i++) c.lineTo(x(lap.x[i]), y(lap.y[i]));
  c.closePath();
  c.stroke();

  // Distance marks on the inside; the start line goes across.
  c.lineCap = "butt";
  for (let m = 0; m < lap.endM; m += k > 1.2 ? 100 : 500) {
    const i = m / stepM;
    const near = 7 * thickness;
    const far = near + (m % 500 ? 4 : 7);
    const [ox, oy] = [lap.outward.x[i], lap.outward.y[i]];
    c.strokeStyle = m ? PALETTE.panelStrong : PALETTE.ink;
    c.lineWidth = m ? 1 : 2;
    c.beginPath();
    c.moveTo(x(lap.x[i]) - ox * (m ? near : -near), y(lap.y[i]) - oy * (m ? near : -near));
    c.lineTo(x(lap.x[i]) - ox * far, y(lap.y[i]) - oy * far);
    c.stroke();
    if (state.corner ? m && m % 500 === 0 && width > 330 : !m && width > 400) {
      write(s, m ? `${m / 1000} km` : "Start", x(lap.x[i]) - ox * (far + 15), y(lap.y[i]) - oy * (far + 11) + 4, {
        colour: FAINT,
        size: 12,
        align: "center",
      });
    }
  }

  const picked = cornerSamples(lap, state.corner);
  if (picked && wall > 0.01) {
    c.globalAlpha = wall;
    for (let i = picked[0]; i <= picked[1]; i++) {
      const [tx, ty] = wallTop(lap, lap.speed, i);
      c.strokeStyle = lap.speed[i] < lap.refSpeed[i] - 2 ? PALETTE.lost : PALETTE.panelStrong;
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(x(lap.x[i] + lap.outward.x[i] * WALL_FOOT), y(lap.y[i] + lap.outward.y[i] * WALL_FOOT));
      c.lineTo(x(tx), y(ty));
      c.stroke();
    }
    for (const [speed, colour, line] of [...(lap.refNumber === null ? [] : [[lap.refSpeed, PALETTE.best, 1.8] as const]), [lap.speed, PALETTE.ink, 2] as const]) {
      c.strokeStyle = colour;
      c.lineWidth = line;
      c.beginPath();
      for (let i = picked[0]; i <= picked[1]; i++) {
        const [tx, ty] = wallTop(lap, speed, i);
        c.lineTo(x(tx), y(ty));
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  c.lineCap = "round";
  let current = "";
  for (let i = 1; i < n; i++) {
    const [colour, line] = trackColour(lap, state.colour, i, thickness);
    if (colour + line !== current) {
      if (current) c.stroke();
      current = colour + line;
      c.beginPath();
      c.strokeStyle = colour;
      c.lineWidth = line;
      c.moveTo(x(lap.x[i - 1]), y(lap.y[i - 1]));
    }
    c.lineTo(x(lap.x[i]), y(lap.y[i]));
  }
  c.stroke();
  c.beginPath();
  c.strokeStyle = PALETTE.ink;
  c.lineWidth = 2.4 * thickness;
  c.moveTo(x(lap.x[n - 1]), y(lap.y[n - 1]));
  c.lineTo(x(lap.x[0]), y(lap.y[0]));
  c.stroke();

  const costlyS = costlyFrom(lap.corners);
  for (const label of labels) {
    const corner = lap.corners[label.number - 1];
    const costly = corner.lossS > costlyS;
    const size = costly ? 16 : 14;
    write(s, corner.name, label.x + 2, label.y + 14, { colour: costly ? PALETTE.ink : PALETTE.inkDim, size, weight: 600 });
    if (costly && !state.corner) {
      write(s, formatSigned(corner.lossS), label.x + label.width - 2, label.y + 14, { colour: PALETTE.lost, size, weight: 600, align: "right" });
    }
  }

  // Both cars at the same moment of their laps.
  const car = (metres: number, colour: string, radius: number) => {
    c.fillStyle = colour;
    c.strokeStyle = PALETTE.background;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x(valueAt(lap, lap.x, metres)), y(valueAt(lap, lap.y, metres)), radius, 0, 7);
    c.fill();
    c.stroke();
  };
  const ghost = state.ghost ?? (lap.refNumber === null ? null : metresAt(lap, valueAt(lap, lap.time, state.at), lap.refTime));
  if (ghost !== null) car(ghost, PALETTE.best, 5.5);
  car(state.at, PALETTE.ink, 6.5);

  const metres = [20, 50, 100, 200, 500, 1000].find((m) => (m / lap.metresPerUnit) * k > 52) ?? 1000;
  const ruler = (metres / lap.metresPerUnit) * k;
  c.fillStyle = FAINT;
  c.fillRect(12, height - 13, ruler, 1.5);
  c.fillRect(12, height - 17, 1.5, 5);
  c.fillRect(11 + ruler, height - 17, 1.5, 5);
  write(s, `${metres} m`, 18 + ruler, height - 9, { colour: FAINT, size: 12 });
}

/** The point of the lap under the pointer, metres, or null when it isn't near the track. */
export function trackUnder(lap: LapView, camera: Camera, width: number, height: number, px: number, py: number): number | null {
  const { k, toMap } = toScreen(camera, width, height);
  const [mx, my] = toMap(px, py);
  let nearest = Infinity;
  let sample = 0;
  for (let i = 0; i < lap.n; i++) {
    const d = (lap.x[i] - mx) ** 2 + (lap.y[i] - my) ** 2;
    if (d < nearest) [nearest, sample] = [d, i];
  }
  return Math.sqrt(nearest) * k < 24 ? sample * lap.stepM : null;
}
