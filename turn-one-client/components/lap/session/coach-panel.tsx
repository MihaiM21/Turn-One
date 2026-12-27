"use client";

import Link from "next/link";

import { useCoaching } from "@/hooks/use-coaching";
import { PANEL_NAMES } from "@/lib/workbench/levels";

import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { useLapStore } from "../use-lap";

const link = "font-semibold text-ink underline underline-offset-2 hover:text-white";

/** What the coach has to say about this lap. A tip about a corner takes you there. */
export function CoachPanel({ sessionId }: { sessionId: string }) {
  const store = useLapStore();
  const { lap } = store;
  const { tips, tipsStatus } = useCoaching(sessionId, lap.number);
  return (
    <Panel
      title={PANEL_NAMES.coach}
      className="flex-1"
      tools={
        <Link href="/simracing/coach" className={toolClass}>
          Ask a question
        </Link>
      }
    >
      {tipsStatus === "locked" ? (
        <PanelNote>
          The coach is part of Pro.{" "}
          <Link href="/pricing" className={link}>
            See the plans
          </Link>
        </PanelNote>
      ) : tipsStatus === "error" ? (
        <PanelNote>The tips didn’t load. Open the page again in a minute.</PanelNote>
      ) : tipsStatus !== "ok" ? (
        <PanelNote>Reading your lap…</PanelNote>
      ) : tips.length ? (
        <ul>
          {tips.map((tip) => {
            const at = tip.distanceM;
            const corner = at == null ? undefined : lap.corners.find((c) => at >= c.fromM && at <= c.toM);
            return (
              <li key={tip.id} className="border-t border-panel-line px-edge py-2.5 first:border-0 first:pt-0.5">
                <p className="font-semibold text-ink">{tip.title}</p>
                <p className="mt-0.5 text-pretty leading-snug text-ink-mid">{tip.detail}</p>
                {at == null ? null : (
                  <button
                    type="button"
                    className={`${link} mt-1.5`}
                    onClick={() => {
                      if (!corner) store.moveTo(at);
                      else if (store.get().corner !== corner.number) store.pick(corner.number);
                    }}
                  >
                    Show {corner?.name ?? "it"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <PanelNote>No tips for this lap.</PanelNote>
      )}
    </Panel>
  );
}
