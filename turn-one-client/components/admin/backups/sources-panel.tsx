"use client";

import type { useAnswer } from "@/components/admin/laps/use-answer";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Setting, Switch } from "@/components/workbench/setting";
import { formatBytes, SOURCE_NAMES, type BackupOverview, type SourceId } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";
import { BACKUPS_PANELS } from "@/lib/workbench/levels";

interface SourcesPanelProps {
  overview: ReturnType<typeof useAnswer<BackupOverview>>;
  leftOut: ReadonlySet<SourceId>;
  onLeftOut: (leftOut: ReadonlySet<SourceId>) => void;
}

/** What a backup is made of, and what to leave out of the next one. */
export function SourcesPanel({ overview, leftOut, onLeftOut }: SourcesPanelProps) {
  const { data, error } = overview;
  const toggle = (id: SourceId, isOn: boolean) => {
    const next = new Set(leftOut);
    if (isOn) next.delete(id);
    // A backup of nothing is no backup.
    else if (next.size < (data?.sources.length ?? 0) - 1) next.add(id);
    onLeftOut(next);
  };
  return (
    <Panel title={BACKUPS_PANELS.sources} className="flex-1">
      {!data ? (
        <PanelNote>{error ? problemText(error, "This didn’t load.") : "Loading…"}</PanelNote>
      ) : (
        <>
          {data.sources.map((source) => (
            <Setting
              key={source.id}
              name={SOURCE_NAMES[source.id]}
              text={
                <>
                  <span className="block text-ink-dim">{[source.sizeBytes === null ? null : formatBytes(source.sizeBytes), source.detail].filter(Boolean).join(" · ")}</span>
                  {source.isAvailable ? null : <span className="block text-lost">{source.problem ?? "Can’t be backed up right now."}</span>}
                </>
              }
            >
              <Switch label={`Include ${SOURCE_NAMES[source.id].toLowerCase()}`} isOn={!leftOut.has(source.id)} onChange={(isOn) => toggle(source.id, isOn)} />
            </Setting>
          ))}
          <p className="border-t border-panel-line px-3 py-2.5 leading-snug text-ink-dim">
            Switch one off to leave it out of the next backup. At least one stays on.
            {data.freeBytes === null ? null : <span className="mt-1 block text-ink-mid">{formatBytes(data.freeBytes)} free on the server</span>}
          </p>
        </>
      )}
    </Panel>
  );
}
