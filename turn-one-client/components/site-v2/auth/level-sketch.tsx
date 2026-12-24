import { costliest } from "@/lib/lap/corners";
import { LAP } from "@/lib/lap/sample";
import type { Layout } from "@/lib/workbench/layout";
import type { LapPanelId } from "@/lib/workbench/levels";
import { PALETTE } from "@/lib/palette";

const [WIDTH, HEIGHT] = [200, 116];

interface Box {
  panel: LapPanelId;
  x: number;
  y: number;
  width: number;
  height: number;
}

function boxes(layout: Layout<LapPanelId>, x: number, y: number, width: number, height: number): Box[] {
  if (typeof layout === "string") return [{ panel: layout, x: x + 1, y: y + 1, width: width - 2, height: height - 2 }];
  let at = 0;
  return layout.parts.flatMap(({ share, layout: part }) => {
    const start = at;
    at += share;
    return layout.split === "row"
      ? boxes(part, x + start * width, y, share * width, height)
      : boxes(part, x, y + start * height, width, share * height);
  });
}

const [left, right, top, bottom] = [Math.min(...LAP.x), Math.max(...LAP.x), Math.min(...LAP.y), Math.max(...LAP.y)];
const outline = (from: number, to: number) => {
  let d = "";
  for (let i = from; i <= to; i += 3) d += `${d ? "L" : "M"}${LAP.x[i].toFixed(0)} ${LAP.y[i].toFixed(0)}`;
  return d;
};
const TRACK = `${outline(0, LAP.n - 1)}Z`;
const LOSSES = costliest(LAP.corners).map((c) => outline(c.fromM / LAP.stepM, c.toM / LAP.stepM));

/** A small drawing of what a level puts on screen, made from its real layout. */
export function LevelSketch({ layout, className }: { layout: Layout<LapPanelId>; className?: string }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true" className={className}>
      {boxes(layout, 0, 0, WIDTH, HEIGHT).map((box) => (
        <g key={box.panel}>
          <rect x={box.x} y={box.y} width={box.width} height={box.height} fill="#020202" />
          <Contents {...box} />
        </g>
      ))}
    </svg>
  );
}

function Contents({ panel, x, y, width, height }: Box) {
  if (panel === "traces") {
    const tall = height > 60;
    const room = (height - 10) * (tall ? 0.55 : 1);
    const points = Array.from({ length: 41 }, (_, i) => {
      const speed = LAP.speed[Math.round((i / 40) * (LAP.n - 1))];
      return `${(x + 5 + (i / 40) * (width - 10)).toFixed(1)},${(y + height - 5 - ((speed - 40) / 250) * room).toFixed(1)}`;
    });
    return (
      <>
        <polyline points={points.join(" ")} fill="none" stroke={PALETTE.ink} strokeWidth={1.2} />
        {tall ? <path d={`M${x + 5} ${y + height * 0.3}h${width - 10}M${x + 5} ${y + height * 0.2}h${width - 10}`} stroke="#666" /> : null}
      </>
    );
  }
  if (panel === "track") {
    const k = Math.min((width - 12) / (right - left), (height - 10) / (bottom - top));
    return (
      <g
        transform={`translate(${x + width / 2 - ((left + right) / 2) * k} ${y + height / 2 - ((top + bottom) / 2) * k}) scale(${k})`}
        fill="none"
        strokeLinejoin="round"
      >
        <path d={TRACK} stroke={PALETTE.ink} strokeWidth={1.5 / k} />
        {LOSSES.map((d) => (
          <path key={d} d={d} stroke={PALETTE.lost} strokeWidth={3.2 / k} />
        ))}
      </g>
    );
  }
  if (panel === "grip") return <circle cx={x + width / 2} cy={y + height / 2} r={Math.min(width, height) * 0.33} fill="none" stroke="#777" />;
  const lines = Math.max(2, Math.floor((height - 6) / 8));
  return Array.from({ length: lines }, (_, i) => {
    const share = panel === "losses" ? ([0.9, 0.7, 0.6, 0.35, 0.3, 0.3, 0.25][i] ?? 0.2) : 0.86;
    const isLoss = panel === "losses" && i < LOSSES.length;
    return <rect key={i} x={x + 5} y={y + 5 + i * 8} width={(width - 10) * share} height={2.6} fill={isLoss ? PALETTE.lost : "#5e5e5e"} />;
  });
}
