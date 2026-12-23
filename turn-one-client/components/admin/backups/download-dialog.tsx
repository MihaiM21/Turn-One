"use client";

import * as Dialog from "@radix-ui/react-alert-dialog";
import { format } from "date-fns";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { useShell } from "@/components/shell/shell-context";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { askForDownload, formatBytes, type Backup } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";

/** The archive holds every account, so the password is asked again. */
export function DownloadDialog({ backup, onClose }: { backup: Backup | null; onClose: () => void }) {
  const { layers } = useShell();
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog.Root open={backup !== null} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Dialog.Portal container={layers}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            opener.current = document.activeElement as HTMLElement | null;
            (e.currentTarget as HTMLElement).querySelector("input")?.focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
          className="fixed left-1/2 top-[22vh] z-50 w-[min(420px,calc(100vw-24px))] -translate-x-1/2 rounded-[5px] bg-panel-raised p-5 text-sm text-ink shadow-[0_24px_80px_#000] outline-none"
        >
          {backup ? <Ask backup={backup} onDone={onClose} /> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Ask({ backup, onDone }: { backup: Backup; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [isAsking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  // Closing the dialog while the password is being checked also calls off the download.
  const asked = useRef<AbortController | null>(null);
  useEffect(() => () => asked.current?.abort(), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!password || isAsking) return;
    const given = password;
    setPassword("");
    setAsking(true);
    setRefusal(null);
    const { signal } = (asked.current = new AbortController());
    try {
      const url = await askForDownload(backup.id, given, signal);
      if (signal.aborted) return;
      // A plain link: the file can be gigabytes, so the browser saves it itself.
      const link = document.createElement("a");
      link.href = url;
      link.download = "";
      document.body.append(link);
      link.click();
      link.remove();
      onDone();
    } catch (error) {
      if (signal.aborted) return;
      setRefusal(problemText(error, "That didn’t work. Wait a minute and try again."));
      setAsking(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Dialog.Title className="text-[17px] font-semibold">
        Download the backup of {format(new Date(backup.createdAt), "d MMM, HH:mm")}
      </Dialog.Title>
      <Dialog.Description className="mt-1.5 text-pretty text-[15px] leading-snug text-ink-mid">
        This file has every account and email address in it. Type your password to download it. It is {formatBytes(backup.sizeBytes)}.
      </Dialog.Description>
      <label className="mt-3 block">
        <span className="text-ink-dim">Password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 block h-10 w-full rounded-[3px] bg-panel px-2.5 text-ink lg:h-[34px]"
        />
      </label>
      {refusal ? (
        <p role="alert" className="mt-2 leading-snug text-lost">
          {refusal}
        </p>
      ) : null}
      <div className="mt-4 flex justify-end gap-2">
        <Dialog.Cancel className={`${buttonClass} bg-panel-active`}>Cancel</Dialog.Cancel>
        <button type="submit" disabled={!password || isAsking} className={mainButtonClass}>
          {isAsking ? "Checking…" : "Download"}
        </button>
      </div>
    </form>
  );
}
