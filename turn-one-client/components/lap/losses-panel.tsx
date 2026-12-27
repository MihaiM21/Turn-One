"use client";

import { adviseCorner, cornerInShort, costliest, describeCorner, toneOf, type Corner } from "@/lib/lap/corners";
import { formatSigned } from "@/lib/lap/format";
import { breakdown, headline } from "@/lib/lap/words";
import { cn } from "@/lib/utils";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { Panel } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { withUnit } from "@/lib/units";
import { useLapState, useLapStore } from "./use-lap";

const TEXT = { lost: "text-lost", gained: "text-gained", level: "text-ink-dim" } as const;
const FILL = { lost: "bg-lost", gained: "bg-gained", level: "bg-panel-strong" } as const;

/** The answer first: which corners cost the time, in order, in words. */
export function LossesPanel({ className }: { className?: string }) {
  const { lap } = useLapStore();
  const level = useLapState((s) => s.level);
  const ranked = [...lap.corners].sort((a, b) => b.lossS - a.lossS);
  const costly = costliest(lap.corners);
  const { speed } = useUnits();
  const talk = level === "new" || level === "intermediate";

  return (
    <Panel title={PANEL_NAMES.losses} className={className}>
      <p className="px-edge pb-3 pt-0.5 text-lead leading-snug text-ink-mid">
        <strong className="font-semibold text-ink">
          {headline(lap)}
        </strong>{" "}
        {breakdown(lap)}
      </p>
      <ol hidden={lap.refNumber === null}>
        {level === "new" && costly.length ? (
          <>
            {costly.map((c) => (
              <LossRow key={c.number} corner={c} text={describeCorner(c, lap.refName, speed)} ranked={ranked} />
            ))}
            <li className="border-t border-panel-line px-edge pb-1.5 pt-3.5 text-ink-dim">The other corners</li>
            {ranked.slice(costly.length).map((c) => (
              <LossRow key={c.number} corner={c} text={cornerInShort(c, lap.refName, speed)} ranked={ranked} />
            ))}
          </>
        ) : (
          ranked.map((c) => (
            <LossRow key={c.number} corner={c} text={talk && costly.includes(c) ? describeCorner(c, lap.refName, speed) : cornerInShort(c, lap.refName, speed)} ranked={ranked} />
          ))
        )}
      </ol>
    </Panel>
  );
}

function LossRow({ corner: c, text, ranked }: { corner: Corner; text: string; ranked: Corner[] }) {
  const store = useLapStore();
  const { speed } = useUnits();
  const picked = useLapState((s) => s.corner === c.number);
  const [most, least] = [Math.max(0, ranked[0].lossS), Math.min(0, ranked[ranked.length - 1].lossS)];
  const span = most - least || 1;
  const zero = (-least / span) * 100;
  const tone = toneOf(c.lossS);
  return (
    <li>
      <button
        type="button"
        aria-expanded={picked}
        onClick={() => store.pick(c.number)}
        className={cn(
          "grid min-h-11 w-full lg:min-h-[2.6em] grid-cols-[30px_minmax(0,1fr)_50px] items-center gap-x-2.5 border-t border-panel-line px-edge py-1 text-left hover:bg-panel @[370px]:grid-cols-[30px_minmax(0,1fr)_92px_50px]",
          picked && "bg-panel-raised hover:bg-panel-raised",
        )}
      >
        <span className="font-figures text-lead font-semibold">{c.name}</span>
        <span className="text-balance py-1 leading-tight text-ink-mid">{text}</span>
        <span className="relative hidden h-[9px] @[370px]:block" aria-hidden="true">
          <span className="absolute inset-y-0 w-px bg-panel-edge" style={{ left: `${zero}%` }} />
          <span
            className={cn("absolute inset-y-0", FILL[tone])}
            style={{ left: `${c.lossS > 0 ? zero : zero + (c.lossS / span) * 100}%`, width: `${Math.max(1.5, (Math.abs(c.lossS) / span) * 100)}%` }}
          />
        </span>
        <span className={cn("text-right font-figures text-lead font-semibold", TEXT[tone])}>{formatSigned(c.lossS)}</span>
      </button>
      {picked ? (
        <div className="bg-panel-raised pb-3.5 pl-edge pr-edge pt-0.5 @[370px]:pl-[52px]">
          <table className="font-figures [&_td]:pr-4 [&_th]:pr-4 [&_th]:text-left [&_th]:font-medium [&_th]:text-ink-dim">
            <thead>
              <tr>
                <td />
                <th scope="col">This lap</th>
                <th scope="col">{store.lap.isRefBest ? "Best lap" : `Lap ${store.lap.refNumber}`}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Slowest</th>
                <td>{withUnit(speed, c.minSpeed)}</td>
                <td className="text-best-text">{withUnit(speed, c.refMinSpeed)}</td>
              </tr>
              <tr>
                <th scope="row">Time in the corner</th>
                <td>{c.timeS.toFixed(2)} s</td>
                <td className="text-best-text">{c.refTimeS.toFixed(2)} s</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2.5 text-pretty leading-snug">
            {c.place ? `${c.place}. ` : null}
            {adviseCorner(c, speed)}
          </p>
        </div>
      ) : null}
    </li>
  );
}
