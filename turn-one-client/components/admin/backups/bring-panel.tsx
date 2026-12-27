"use client";

import { useRef, useState, useSyncExternalStore } from "react";

import { buttonClass } from "@/components/workbench/button";
import { Panel } from "@/components/workbench/panel";
import { cancelUpload, isUploading, onUploadChange, progressText, sendBackup, stoppedLine, uploadNow, type Upload } from "@/lib/admin/upload";
import { cn } from "@/lib/utils";
import { BACKUPS_PANELS } from "@/lib/workbench/levels";

import { CopyForm } from "./copy-form";

export const useUpload = (): Upload => useSyncExternalStore(onUploadChange, uploadNow, () => IDLE);
const IDLE: Upload = { is: "idle" };

/** A backup file from somewhere else, or another database read into one. */
export function BringPanel({ onCopied }: { onCopied: () => void }) {
  const upload = useUpload();
  const picker = useRef<HTMLInputElement>(null);
  const [isOver, setOver] = useState(false);
  const busy = isUploading(upload);
  const take = (file: File | undefined) => file && void sendBackup(file);

  return (
    <Panel title={BACKUPS_PANELS.bring} className="flex-1">
      <div
        onDragOver={(e) => {
          if (busy || !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!busy) take(e.dataTransfer.files[0]);
        }}
        className={cn("px-edge pb-3", isOver && "outline-2 -outline-offset-4 outline-dashed outline-ink")}
      >
        <h4 className="font-semibold text-ink">Upload a backup</h4>
        <p className="mt-0.5 max-w-[56ch] leading-snug text-ink-mid">A backup file made by Turn One, here or on another server. Only use a file you trust.</p>
        <input
          ref={picker}
          type="file"
          accept=".zip"
          aria-label="Backup file"
          className="hidden"
          onChange={(e) => {
            take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {busy && upload.is !== "idle" && "size" in upload ? (
          <div className="mt-2">
            <p className="text-ink [overflow-wrap:anywhere]">{upload.name}</p>
            <div role="progressbar" aria-label={`Uploading ${upload.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor((upload.received / upload.size) * 100) || 0} className="mt-1.5 h-[3px] bg-panel-active">
              <div className="h-full bg-ink transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(upload.received / upload.size) * 100 || 0}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-ink-mid">{upload.is === "finishing" ? "Handing it over…" : upload.is === "starting" ? "Starting…" : progressText(upload.received, upload.size)}</p>
              <button type="button" onClick={cancelUpload} className={buttonClass}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            {upload.is === "stopped" ? (
              <p role="alert" className="mt-2 leading-snug text-lost [overflow-wrap:anywhere]">
                {upload.name}: {stoppedLine(upload.received)} {upload.problem}
              </p>
            ) : null}
            {upload.is === "refused" ? (
              <p role="alert" className="mt-2 leading-snug text-lost">
                {upload.problem}
              </p>
            ) : null}
            {upload.is === "sent" ? (
              <p role="status" className="mt-2 leading-snug text-ink [overflow-wrap:anywhere]">
                {upload.name} is here. It shows in the list once it has been checked.
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button type="button" onClick={() => picker.current?.click()} className={buttonClass}>
                Choose a file
              </button>
              {upload.is === "stopped" ? (
                <button type="button" onClick={cancelUpload} className={buttonClass}>
                  Cancel
                </button>
              ) : (
                <span className="text-ink-dim">or drop it here</span>
              )}
            </div>
          </>
        )}
      </div>
      <div className="border-t border-panel-line px-edge py-3">
        <h4 className="font-semibold text-ink">Copy another database</h4>
        <p className="mt-0.5 max-w-[56ch] leading-snug text-ink-mid">Reads another Turn One database and keeps it here as a backup. Nothing changes until you restore it.</p>
        <CopyForm onCopied={onCopied} />
      </div>
    </Panel>
  );
}
