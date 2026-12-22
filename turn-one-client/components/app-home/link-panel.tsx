"use client";

import Link from "next/link";

import { formatLastSeen } from "@/components/dashboard/shell/link-status-pill";
import { useShell } from "@/components/shell/shell-context";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { HOME_PANELS } from "@/lib/workbench/levels";

/** The computer your laps come from. */
export function LinkPanel() {
  const { link } = useShell();
  const device = link.kind === "online" || link.kind === "offline" ? link.device : null;
  const figures: [string, string | null][] = [
    ["Computer", device?.name ?? null],
    ["Now", link.kind === "online" ? "Connected" : `Last seen ${formatLastSeen(device?.lastSeenAt)}`],
    ["Version", device?.appVersion ?? null],
  ];
  return (
    <Panel
      title={HOME_PANELS.link}
      className="flex-1"
      tools={
        <Link href={link.kind === "none" ? "/simracing/download" : "/link"} className={toolClass}>
          {link.kind === "none" ? "Set it up" : "Computers"}
        </Link>
      }
    >
      {device ? (
        <dl className="px-3 pb-3">
          {figures.map(([name, value]) =>
            value ? (
              <div key={name} className="flex min-h-[2em] items-baseline justify-between gap-4">
                <dt className="text-ink-dim">{name}</dt>
                <dd className="truncate font-figures font-semibold">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
      ) : (
        <PanelNote>{link.kind === "loading" ? "Checking…" : link.kind === "none" ? "No computer is signed in to Turn One Link yet." : "Turn One Link hasn’t been seen yet."}</PanelNote>
      )}
    </Panel>
  );
}
