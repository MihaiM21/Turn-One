import type { ReactNode } from "react";

import { PALETTE } from "@/lib/palette";

import { DATA } from "./sketch-data";

const TYRE: Record<string, string> = { S: PALETTE.lost, M: PALETTE.brake, H: PALETTE.ink, I: PALETTE.gained, W: "#4da3ff" };
const [BLUE, ORANGE, TEAL] = ["#4da3ff", "#ff8a3d", "#2fd0c8"];

const line = (d: string, colour: string, key?: string | number, width = 1.6) => (
  <path key={key} d={d} fill="none" stroke={colour} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
);
const lines = (all: (string | number)[][]) => all.map(([d, colour], i) => line(String(d), String(colour), i)).reverse();
const axis = <path d="M8 78H152" stroke={PALETTE.panelEdge} strokeWidth="1" />;

/** The circuit in short pieces, each with a colour of its own. */
const circuit = (colour: (i: number) => string) =>
  DATA.track.slice(1).map(([x, y], i) => <path key={i} d={`M${DATA.track[i][0]} ${DATA.track[i][1]}L${x} ${y}`} stroke={colour(i)} strokeWidth="2.6" strokeLinecap="round" />);

const mix = (from: number[], to: number[], share: number) => `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * share)).join()})`;
const heat = (v: number) => (v > 0 ? mix([38, 37, 36], [255, 82, 99], v / 9) : mix([38, 37, 36], [0, 200, 60], -v / 9));

function radar(shapes: [number[], string][]) {
  const at = (share: number, i: number, of: number) => {
    const a = (i / of) * Math.PI * 2 - Math.PI / 2;
    return `${(80 + Math.cos(a) * 37 * share).toFixed(1)} ${(43 + Math.sin(a) * 37 * share).toFixed(1)}`;
  };
  const ring = (share: number) => `M${[0, 1, 2, 3, 4, 5].map((i) => at(share, i, 6)).join("L")}Z`;
  return (
    <>
      {[1, 0.66, 0.33].map((share) => (
        <path key={share} d={ring(share)} fill="none" stroke={PALETTE.panelEdge} strokeWidth="1" />
      ))}
      {shapes.map(([values, colour]) => (
        <path key={colour} d={`M${values.map((v, i) => at(v, i, values.length)).join("L")}Z`} fill={colour} fillOpacity="0.18" stroke={colour} strokeWidth="1.6" strokeLinejoin="round" />
      ))}
    </>
  );
}

/** One for each plot: the shape of its chart, small. */
const DRAWN: Record<string, () => ReactNode> = {
  topspeeds: () => DATA.speeds.map(([w, colour], i) => <rect key={i} x="8" y={7 + i * 9} width={w} height="6" rx="1" fill={String(colour)} />),
  throttle_average: () => DATA.throttle.map(([h, colour], i) => <rect key={i} x={10 + i * 12} y={78 - Number(h)} width="7" height={h} rx="1" fill={String(colour)} />),
  speed_distribution: () => (
    <>
      {DATA.spread.map((h, i) => (
        <rect key={i} x={9 + i * 8} y={78 - h} width="6.4" height={h} fill={mix([77, 163, 255], [255, 138, 61], i / 17)} />
      ))}
    </>
  ),
  laptime: () => (
    <>
      {axis}
      {line(String(DATA.laps[0][0]), PALETTE.ink)}
    </>
  ),
  lap_distribution: () => (
    <>
      {axis}
      {lines(DATA.laps)}
    </>
  ),
  lap_distribution_candlestick: () =>
    DATA.boxes.map(([low, q1, mid, q3, high, colour], i) => {
      const x = 14 + i * 16.5;
      return (
        <g key={i} stroke={String(colour)} strokeWidth="1.5">
          <path d={`M${x} ${low}V${high}`} />
          <rect x={x - 4.5} y={q3} width="9" height={Math.max(3, Number(q1) - Number(q3))} fill={String(colour)} fillOpacity="0.35" />
          <path d={`M${x - 4.5} ${mid}h9`} stroke={PALETTE.ink} />
        </g>
      );
    }),
  track_comparison: () => circuit((i) => (DATA.duelSide[i] ? BLUE : ORANGE)),
  throttle_brake: () => (
    <>
      {line(DATA.pedals[0], TEAL)}
      {line(DATA.pedals[1], PALETTE.brake)}
    </>
  ),
  session_results: () => DATA.gaps.map(([w, colour], i) => (
    <g key={i} fill={String(colour)}>
      <rect x="8" y={7 + i * 8.2} width="10" height="5" rx="1" />
      <rect x="22" y={7 + i * 8.2} width={w} height="5" rx="1" fillOpacity="0.55" />
    </g>
  )),
  tyre_stint: () => DATA.stints.flatMap((stints, i) => stints.map(([from, to, c], j) => <rect key={`${i}-${j}`} x={from} y={8 + i * 10} width={Number(to) - Number(from) - 1.5} height="7" rx="1" fill={TYRE[String(c)]} />)),
  theoretical_best: () => DATA.best.map(([ideal, real, colour], i) => (
    <g key={i}>
      <path d={`M${ideal} ${11 + i * 9}H${real}`} stroke={String(colour)} strokeWidth="2.5" />
      <circle cx={ideal} cy={11 + i * 9} r="2.6" fill={PALETTE.best} />
      <circle cx={real} cy={11 + i * 9} r="2.6" fill={String(colour)} />
    </g>
  )),
  track_evolution: () => (
    <>
      {axis}
      {line(DATA.evolution, PALETTE.gained, undefined, 2)}
    </>
  ),
  corner_duel: () => (
    <>
      <path d={`M6 42L${DATA.duel.map((p) => p.join(" ")).join("L")}L154 42Z`} fill={BLUE} fillOpacity="0.16" />
      <path d="M6 42H154" stroke={PALETTE.panelStrong} strokeDasharray="3 3" />
      {line(`M${DATA.duel.map((p) => p.join(" ")).join("L")}`, BLUE, undefined, 2)}
    </>
  ),
  teammate_battle: () => DATA.mates.map(([share, a, b], i) => (
    <g key={i}>
      <rect x="8" y={8 + i * 10} width={(Number(share) / 100) * 144 - 1} height="7" rx="1" fill={String(a)} />
      <rect x={8 + (Number(share) / 100) * 144} y={8 + i * 10} width={(1 - Number(share) / 100) * 144} height="7" rx="1" fill={String(b)} fillOpacity="0.45" />
    </g>
  )),
  session_weather: () => (
    <>
      {axis}
      {line(DATA.weather[0], ORANGE, "track", 2)}
      {line(DATA.weather[1], BLUE, "air", 2)}
    </>
  ),
  track_map: () => circuit((i) => mix([77, 163, 255], [255, 138, 61], Math.max(0, Math.min(1, (DATA.track[i][2] - 80) / 250)))),
  position_changes: () => lines(DATA.places),
  race_gaps: () => lines(DATA.race),
  tyre_degradation: () => DATA.wear.map(([x, y, c], i) => <circle key={i} cx={x} cy={y} r="1.9" fill={TYRE[String(c)]} fillOpacity="0.85" />),
  pit_strategy: () => (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
        <path key={i} d={`M10 ${8 + i * 8.4}H152`} stroke={PALETTE.panelEdge} strokeWidth="1" />
      ))}
      {DATA.stops.map(([lap, row, c], i) => (
        <circle key={i} cx={lap} cy={8 + Number(row) * 8.4} r="3.2" fill={TYRE[String(c)]} />
      ))}
    </>
  ),
  race_pace_heatmap: () => DATA.heat.flatMap((row, i) => row.map((v, j) => <rect key={`${i}-${j}`} x={8 + j * 7.2} y={7 + i * 8} width="6.6" height="7.2" fill={heat(v)} />)),
  race_story: () => (
    <>
      {lines(DATA.race.slice(0, 4))}
      {[44, 78, 113].map((x) => (
        <path key={x} d={`M${x} 6V78`} stroke={PALETTE.panelStrong} strokeDasharray="2 3" />
      ))}
    </>
  ),
  form_guide: () => lines(DATA.places.slice(0, 4)),
  driver_radar_season: () => radar([[[0.9, 0.82, 0.7, 0.88, 0.76, 0.94], BLUE], [[0.72, 0.9, 0.84, 0.62, 0.9, 0.7], ORANGE]]),
  driver_radar_career: () => radar([[[0.95, 0.74, 0.9, 0.8, 0.86, 0.72], TEAL]]),
  driver_radar_session: () => radar([[[0.78, 0.94, 0.66, 0.9, 0.7, 0.85], ORANGE]]),
};

/** What a plot looks like, before there is one. */
export function Sketch({ plot, className }: { plot: string; className?: string }) {
  const draw = DRAWN[plot];
  return (
    <svg viewBox="0 0 160 84" aria-hidden="true" className={className} fill="none">
      {draw ? draw() : axis}
    </svg>
  );
}

export const hasSketch = (plot: string) => plot in DRAWN;
