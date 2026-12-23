"use client";

import { format } from "date-fns";
import { useState } from "react";

import type { useAnswer } from "@/components/admin/laps/use-answer";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { contentsOf, deleteBackup, formatBytes, leftOutLine, makeBackup, PART_WORDS, SOURCE_NAMES, type Backup, type BackupOverview, type SourceId } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";
import { cn } from "@/lib/utils";
import { BACKUPS_PANELS } from "@/lib/workbench/levels";

import { DownloadDialog } from "./download-dialog";

const when = (at: string) => format(new Date(at), "d MMM, HH:mm");
const rowButton = "h-8 rounded-[3px] bg-panel-raised px-2.5 font-sans text-[13px] font-semibold hover:bg-panel-active lg:h-6";

export function BackupsPanel({ overview, leftOut }: { overview: ReturnType<typeof useAnswer<BackupOverview>>; leftOut: ReadonlySet<SourceId> }) {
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

  const columns: Column<Backup>[] = [
    { title: "When", isName: true, cell: (b) => <b className="font-semibold">{when(b.createdAt)}</b> },
    { title: "Size", cell: (b) => (b.state === "ready" ? formatBytes(b.sizeBytes) : <None />) },
    { title: "Made by", isName: true, cell: (b) => b.createdBy, className: "hidden @[620px]:table-cell" },
    { title: "Contents", isName: true, cell: (b) => <Held backup={b} />, className: "w-full whitespace-normal" },
    {
      title: "Actions",
      hideTitle: true,
      cell: (b) => (
        <span className="flex flex-col justify-end gap-1 py-1 @[520px]:flex-row">
          {b.state === "ready" ? (
            <button type="button" aria-label={`Download the backup of ${when(b.createdAt)}`} onClick={() => setDownloading(b)} className={rowButton}>
              Download
            </button>
          ) : null}
          <button type="button" aria-label={`Delete the backup of ${when(b.createdAt)}`} onClick={() => setLeaving(b)} className={rowButton}>
            Delete
          </button>
        </span>
      ),
    },
  ];

  return (
    <Panel title={BACKUPS_PANELS.backups} className="flex-1">
      <div className="px-3 pb-3">
        <p className="max-w-[60ch] text-pretty text-[1.07em] leading-snug text-ink-mid">One file with everything Turn One keeps: accounts, laps, raw data and uploaded files.</p>
        <button type="button" disabled={!data || !!running || isStarting} onClick={() => void make()} className={cn(mainButtonClass, "mt-2.5")}>
          {running || isStarting ? "Making a backup…" : "Make a backup"}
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
            <p className="text-ink">Started {when(running.createdAt)} by {running.createdBy}. You can leave this page.</p>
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
        <DataTable columns={columns} rows={made} rowKey={(b) => b.id} />
      )}
      {data ? (
        <div className="border-t border-panel-line px-3 py-2.5">
          <p className="max-w-[72ch] text-pretty leading-snug text-ink-dim">
            The newest {data.keep} are kept on the server. Download one and keep it somewhere else too: if the server is lost, these are lost with it.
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

function Held({ backup }: { backup: Backup }) {
  if (backup.state === "failed") {
    return <span className="block py-1 leading-tight text-lost">Failed. {backup.problem ?? backup.parts.map((p) => p.problem).filter(Boolean).join(" ")}</span>;
  }
  const { text, isProblem, reason } = contentsOf(backup);
  return (
    <span className="block py-1 leading-tight">
      <span className={isProblem ? "text-lost" : undefined}>{text}</span>
      {reason ? <span className="block text-ink-dim">{reason}</span> : null}
    </span>
  );
}
