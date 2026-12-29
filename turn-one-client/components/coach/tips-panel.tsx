"use client";

import Link from "next/link";

import { linkClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useUnits } from "@/hooks/use-units";
import { formatMetres } from "@/lib/lap/format";
import { COACH_PANELS } from "@/lib/workbench/levels";

import type { Coach } from "./use-coach";

export function TipsPanel({ coach }: { coach: Coach }) {
  const { tips, tipsStatus, sessionId } = coach;
  return (
    <Panel title={COACH_PANELS.tips} className="flex-1">
      {coach.isCompared ? <Losses coach={coach} /> : null}
      {!sessionId ? (
        <PanelNote>There are tips once you have a session.</PanelNote>
      ) : tipsStatus === "locked" ? (
        <PanelNote>
          The coach is part of Pro. Comparing a lap with your best is free: pick one above.{" "}
          <Link href="/pricing" className={linkClass}>
            See the plans
          </Link>
        </PanelNote>
      ) : tipsStatus === "error" ? (
        <p role="alert" className="px-edge pb-3 leading-snug text-lost">
          The tips didn’t load. Open the page again in a minute.
        </p>
      ) : tipsStatus !== "ok" ? (
        <PanelNote>Reading your laps…</PanelNote>
      ) : !tips.length ? (
        <PanelNote>No tips for this.</PanelNote>
      ) : (
        <ul>
          {tips.map((tip) => (
            <li key={tip.id} className="border-t border-panel-line px-edge py-2.5 first:border-0 first:pt-0.5">
              <p className="font-semibold text-ink">{tip.title}</p>
              <p className="mt-0.5 text-pretty leading-snug text-ink-mid">{tip.detail}</p>
              <p className="mt-0.5 text-ink-dim">{[tip.lapNumber != null ? `Lap ${tip.lapNumber}` : null, tip.category].filter(Boolean).join(", ")}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Where the picked lap lost time against the best one of the session. */
function Losses({ coach }: { coach: Coach }) {
  const { speed } = useUnits();
  const { losses, lapNumber, best } = coach;
  const found = losses.isStale ? undefined : losses.data;
  return (
    <section aria-label={`Lap ${lapNumber} against your best`} className="border-b border-panel-line pb-1">
      <p className="px-edge pb-1 font-semibold">
        Lap {lapNumber} against lap {best}
        {found?.length ? <span className="ml-2 font-figures text-lost">+{found.reduce((sum, l) => sum + l.lostSeconds, 0).toFixed(3)} s</span> : null}
      </p>
      {losses.error && !losses.isStale ? (
        <PanelNote>The two laps couldn’t be compared.</PanelNote>
      ) : !found ? (
        <PanelNote>Comparing the laps…</PanelNote>
      ) : !found.length ? (
        <PanelNote>No place stands out where it lost time.</PanelNote>
      ) : (
        <>
          <ol>
            {found.map((loss) => (
              <li key={loss.startM} className="border-t border-panel-line px-edge py-2">
                <p className="font-figures">
                  <span className="font-semibold text-lost">+{loss.lostSeconds.toFixed(3)} s</span>
                  <span className="ml-2.5 text-ink-dim">
                    {formatMetres(loss.startM)} to {formatMetres(loss.endM)}
                    {loss.speedDeltaKmh < -1 ? `, ${speed.of(-loss.speedDeltaKmh).toFixed(speed.digits)} ${speed.name} slower` : ""}
                  </span>
                </p>
                <p className="mt-0.5 text-pretty leading-snug text-ink-mid">{loss.cause}</p>
              </li>
            ))}
          </ol>
          <PanelNote>Read from your traces and pedals. Traffic or a cut can bend a lap, so check each one.</PanelNote>
        </>
      )}
    </section>
  );
}
