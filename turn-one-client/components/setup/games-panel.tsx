"use client";

import { formatDistanceToNow } from "date-fns";
import { useEffect, useState } from "react";

import { Panel } from "@/components/workbench/panel";
import type { SimSession } from "@/lib/simracing/api";
import { SIM_SUPPORT, simMeta } from "@/lib/simracing/sims";
import { SETUP_PANELS } from "@/lib/workbench/levels";

import { Fold } from "./fold";

// Port 20777 and the formats match the Link source. `anchor` is what `SimMeta.guide` links to.
const GUIDES: { anchor: string; title: string; steps: string[]; note?: string }[] = [
  {
    anchor: "acc",
    title: "Assetto Corsa Competizione",
    steps: [
      "Nothing to switch on in the game: ACC publishes its telemetry for dashboards by default.",
      "Start Turn One Link (before or after ACC) and sign in.",
      "Drive. Every lap is recorded locally and uploaded when the session ends.",
    ],
  },
  {
    anchor: "f1",
    title: "EA SPORTS F1 25 (early support)",
    steps: [
      "In the game: Settings → Telemetry Settings → UDP Telemetry: On.",
      "UDP Format: 2025, or 2026 if you own the 2026 Season Pack (the game picks 2026 for new players). UDP Port: 20777. Send rate: 20 Hz or higher.",
      "Same PC: UDP IP Address 127.0.0.1. PS5 or Xbox: enter the IP address of the PC running Link, on the same network.",
      "Start Turn One Link. On console, switch on Settings → Telemetry → \"F1 on PlayStation / Xbox\"; Link's log then shows the IP and port to enter in the game.",
    ],
    note: `${SIM_SUPPORT.early.note} If no laps appear from a PS5 or Xbox, tell us on Discord which console and game you use.`,
  },
  {
    anchor: "iracing",
    title: "iRacing (early support)",
    steps: [
      "Nothing to switch on: Link reads the telemetry iRacing exposes to companion apps.",
      "Start Turn One Link, then join a session. Link opens a new Turn One session whenever iRacing changes session.",
    ],
    note: `${SIM_SUPPORT.early.note} Laps rank once the track and car are confirmed in our catalog.`,
  },
  {
    anchor: "ac",
    title: "Assetto Corsa (experimental)",
    steps: ["Start Turn One Link while Assetto Corsa is running."],
    note: "Experimental: lap validity isn't read yet, so AC laps are recorded but never rank on leaderboards.",
  },
];

export function GamesPanel({ sessions }: { sessions: SimSession[] | undefined }) {
  // A link to one sim's guide opens it.
  const [anchor] = useState(() => (typeof window === "undefined" ? "" : window.location.hash.slice(1)));
  useEffect(() => {
    if (GUIDES.some((g) => g.anchor === anchor)) document.getElementById(anchor)?.scrollIntoView({ block: "nearest" });
  }, [anchor]);

  const lastFrom = (anchor: string) =>
    sessions?.filter((s) => simMeta(s.source)?.guide === anchor).sort((a, b) => +new Date(b.startedAt) - +new Date(a.startedAt))[0];

  return (
    <Panel title={SETUP_PANELS.games} className="flex-1">
      <div id="guides">
        {GUIDES.map((guide) => {
          const last = lastFrom(guide.anchor);
          return (
            <Fold
              key={guide.anchor}
              id={guide.anchor}
              group="sim"
              isOpen={guide.anchor === anchor || undefined}
              title={guide.title}
              aside={sessions ? (last ? `Received ${formatDistanceToNow(new Date(last.startedAt), { addSuffix: true })}` : "No session yet") : null}
            >
              <ol className="list-decimal space-y-1 pl-4">
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {guide.note ? <p className="mt-2 text-ink-dim">{guide.note}</p> : null}
            </Fold>
          );
        })}
      </div>
    </Panel>
  );
}
