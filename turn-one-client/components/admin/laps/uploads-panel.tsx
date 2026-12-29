"use client";

import { format } from "date-fns";

import { Panel, PanelNote } from "@/components/workbench/panel";
import { formatBytes } from "@/lib/admin/backups";
import { problemText, type LostUpload } from "@/lib/admin/laps";
import { groupThousands } from "@/lib/lap/format";
import { ADMIN_LAPS_PANELS } from "@/lib/workbench/levels";

import type { useAnswer } from "@/hooks/use-answer";

/** Laps Link sent that never became a lap. */
export function UploadsPanel({ uploads }: { uploads: ReturnType<typeof useAnswer<{ items: LostUpload[]; total: number }>> }) {
  const { data, error } = uploads;
  return (
    <Panel title={ADMIN_LAPS_PANELS.uploads} className="flex-1">
      {!data ? (
        <PanelNote>{error ? problemText(error, "The uploads didn’t load.") : "Loading…"}</PanelNote>
      ) : !data.items.length ? (
        <PanelNote>Every lap Link sent has arrived.</PanelNote>
      ) : (
        <>
          <ul>
            {data.items.map((u) => (
              <li key={u.id} className="border-t border-panel-line px-edge py-2 leading-snug first:border-t-0 first:pt-0.5">
                <p className="font-semibold text-ink">
                  {u.driver?.username ?? "Deleted account"}, lap {u.lapNumber}
                </p>
                <p className="text-ink-dim">
                  {format(new Date(u.receivedAt), "d MMM, HH:mm")} · {formatBytes(u.sizeBytes)}
                </p>
                <p className="text-lost [overflow-wrap:anywhere]">{u.error ?? "Never processed"}</p>
              </li>
            ))}
          </ul>
          {data.total > data.items.length ? (
            <p className="border-t border-panel-line px-edge py-2 text-ink-dim">
              The newest {data.items.length} of {groupThousands(data.total)}.
            </p>
          ) : null}
        </>
      )}
    </Panel>
  );
}
