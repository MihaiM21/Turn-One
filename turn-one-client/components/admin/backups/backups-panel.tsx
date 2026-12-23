"use client";

import { format } from "date-fns";
import { useState } from "react";

import type { useAnswer } from "@/components/admin/laps/use-answer";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { contentsOf, deleteBackup, formatBytes, leftOutLine, makeBackup, originLine, PART_WORDS, SOURCE_NAMES, type Backup, type BackupOverview, type SourceId } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";
import { cn } from "@/lib/utils";
import { BACKUPS_PANELS } from "@/lib/workbench/levels";

import { DownloadDialog } from "./download-dialog";

const when = (at: string) => format(new Date(at), "d MMM, HH:mm");
const rowButton = "h-8 rounded-[3px] bg-panel-raised px-2.5 font-sans text-[13px] font-semibold hover:bg-panel-active lg:h-6";

interface BackupsPanelProps {
  overview: ReturnType<typeof useAnswer<BackupOverview>>;
  leftOut: ReadonlySet<SourceId>;
  onRestore: (backup: Backup) => void;
}

export function BackupsPanel({ overview, leftOut, onRestore }: BackupsPanelProps) {
  const { data, error, reload } = overview;
  const [isStarting, setStarting] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<Backup | null>(null);
  const [leaving, setLeaving] = useState<Backup | null>(null);

  const running = data?.backups.find((b) => b.state === "running");
  const made = data?.backups.filter((b) => b.state !== "running") ?? [];

  async function make() {
    setStarting(true);
    setRefusal(null);
    try {
      await makeBackup(leftOut);
    } catch (e) {
      setRefusal(problemText(e, "The backup didn’t start. Try again."));
    }
    reload();
    setStarting(false);
  }

  async function remove(backup: Backup) {
    setRefusal(null);
    try {
      await deleteBackup(backup.id);
    } catch (e) {
      setRefusal(problemText(e, "The backup wasn’t deleted. Try again."));
    }
    reload();
  }

  const actions = (b: Backup) => (
    <>
      {b.state === "ready" ? (
        <>
          <button type="button" aria-label={`Download the backup of ${when(b.createdAt)}`} onClick={() => setDownloading(b)} className={rowButton}>
            Download
          </button>
          {b.restore.isPossible ? (
            <button type="button" aria-label={`Restore the backup of ${when(b.createdAt)}`} onClick={() => onRestore(b)} className={rowButton}>
              Restore
            </button>
          ) : null}
        </>
      ) : null}
      <button type="button" aria-label={`Delete the backup of ${when(b.createdAt)}`} onClick={() => setLeaving(b)} className={rowButton}>
        Delete
      </button>
    </>
  );

  const columns: Column<Backup>[] = [
    {
      title: "When",
      isName: true,
      cell: (b) => (
        <span className="block py-1 leading-tight">
          <b className="font-semibold">{when(b.createdAt)}</b>
          <Origin backup={b} className="w-[24ch] whitespace-normal" />
        </span>
      ),
    },
    { title: "Size", cell: (b) => (b.state === "ready" ? formatBytes(b.sizeBytes) : <None />) },
    { title: "Made by", isName: true, cell: (b) => b.createdBy, className: "hidden @[720px]:table-cell" },
    { title: "Contents", isName: true, cell: (b) => <Held backup={b} />, className: "w-full whitespace-normal" },
    { title: "Actions", hideTitle: true, cell: (b) => <span className="flex flex-col items-stretch justify-end gap-1 py-1 @[640px]:flex-row">{actions(b)}</span> },
  ];

  return (
    <Panel title={BACKUPS_PANELS.backups} className="flex-1">
      <div className="px-3 pb-3">
        <p className="max-w-[60ch] text-pretty text-[1.07em] leading-snug text-ink-mid">One file with everything Turn One keeps: accounts, laps, raw data and uploaded files.</p>
        <button type="button" disabled={!data || !!running || isStarting} onClick={() => void make()} className={cn(mainButtonClass, "mt-2.5")}>
          {(running && running.origin !== "copied") || isStarting ? "Making a backup…" : "Make a backup"}
        </button>
        {leftOutLine(leftOut) && !running ? <p className="mt-1.5 leading-snug text-ink-mid">{leftOutLine(leftOut)}</p> : null}
        {refusal ? (
          <p role="alert" className="mt-2 leading-snug text-lost">
            {refusal}
          </p>
        ) : null}
        {error ? (
          <div role="alert" className="mt-2">
            <p className="leading-snug text-lost">{problemText(error, "The backups didn’t load.")}</p>
            <button type="button" onClick={reload} className={cn(buttonClass, "mt-2")}>
              Try again
            </button>
          </div>
        ) : null}
        {running ? (
          <div role="status" className="mt-3 border-y border-panel-line py-2">
            <p className="text-ink">
              {running.origin === "copied" ? `${originLine(running)}. ` : ""}Started {when(running.createdAt)} by {running.createdBy}. You can leave this page.
            </p>
            <ul className="mt-1.5">
              {running.parts.map((part) => (
                <li key={part.id} className="flex max-w-[360px] justify-between gap-3 leading-snug">
                  <span className="text-ink-mid">{SOURCE_NAMES[part.id]}</span>
                  <span className={part.state === "done" ? "text-gained" : part.state === "failed" ? "text-lost" : part.state === "running" ? "text-ink" : "text-ink-dim"}>{PART_WORDS[part.state]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {!data ? (
        error ? null : <PanelNote>Loading the backups…</PanelNote>
      ) : !made.length ? (
        running ? null : <PanelNote>No backup has been made yet.</PanelNote>
      ) : (
        <>
          <div className="hidden @[520px]:block">
            <DataTable columns={columns} rows={made} rowKey={(b) => b.id} />
          </div>
          {/* A table of this many columns and three buttons doesn't fit a phone. */}
          <ul className="@[520px]:hidden">
            {made.map((b) => (
              <li key={b.id} className="border-t border-panel-line px-3 py-2">
                <p className="flex justify-between gap-3">
                  <b className="font-semibold">{when(b.createdAt)}</b>
                  <span className="text-ink-mid">{b.state === "ready" ? formatBytes(b.sizeBytes) : null}</span>
                </p>
                <Origin backup={b} />
                <Held backup={b} />
                <span className="mt-1 flex flex-wrap gap-1.5">{actions(b)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {data ? (
        <div className="border-t border-panel-line px-3 py-2.5">
          <p className="max-w-[72ch] text-pretty leading-snug text-ink-dim">
            The newest {data.keep} made here are kept on the server, 3 brought in and 2 made before a restore. Download one and keep it somewhere else too: if the server is lost, these are lost with it.
          </p>
        </div>
      ) : null}
      <DownloadDialog backup={downloading} onClose={() => setDownloading(null)} />
      <Confirm
        isOpen={leaving !== null}
        onOpenChange={(isOpen) => !isOpen && setLeaving(null)}
        title={`Delete the backup of ${leaving ? when(leaving.createdAt) : ""}?`}
        text="The file is removed from the server. Copies you downloaded stay."
        action="Delete it"
        onConfirm={() => leaving && void remove(leaving)}
      />
    </Panel>
  );
}

function Origin({ backup, className }: { backup: Backup; className?: string }) {
  const line = originLine(backup);
  return line ? (
    <span className={cn("block text-ink-dim [overflow-wrap:anywhere]", className)}>
      {line}
    </span>
  ) : null;
}

function Held({ backup }: { backup: Backup }) {
  if (backup.state === "checking") return <span className="block py-1 text-ink">Being checked…</span>;
  if (backup.state === "failed") {
    return <span className="block py-1 leading-tight text-lost">Failed. {backup.problem ?? backup.parts.map((p) => p.problem).filter(Boolean).join(" ")}</span>;
  }
  const { text, isProblem, reason } = contentsOf(backup);
  const isBrought = backup.origin === "uploaded" || backup.origin === "copied";
  return (
    <span className="block py-1 leading-tight">
      <span className={isProblem ? "text-lost" : undefined}>{text}</span>
      {reason ? <span className="block text-ink-dim">{reason}</span> : null}
      {!backup.restore.isPossible ? (
        <span className="block text-ink-dim">Can’t be restored. {backup.restore.problem}</span>
      ) : isBrought ? (
        <span className="block text-gained">Ready to restore</span>
      ) : null}
    </span>
  );
}
