"use client";

import * as Dialog from "@radix-ui/react-alert-dialog";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { useAuth } from "@/components/auth/auth-provider";
import { useShell } from "@/components/shell/shell-context";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Switch } from "@/components/workbench/setting";
import { changedLine, dataDate, partLine, partsOf, restoreLines, SOURCE_NAMES, startRestore, stepsOf, when, type Backup, type RestoreJob, type SourceId } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";
import { cn } from "@/lib/utils";

import type { useRestore, Watched } from "./use-restore";

const dangerClass = cn(mainButtonClass, "bg-crimson text-ink hover:bg-crimson hover:brightness-110");
const quietClass = cn(buttonClass, "bg-panel-active");

interface RestoreDialogProps {
  /** The one being asked about. */
  backup: Backup | null;
  restore: ReturnType<typeof useRestore>;
  backups: Backup[];
  onClose: () => void;
}

/** Asks what to restore, and then shows how far it is. */
export function RestoreDialog({ backup, restore, backups, onClose }: RestoreDialogProps) {
  const { layers } = useShell();
  const opener = useRef<HTMLElement | null>(null);
  const [isSending, setSending] = useState(false);
  const { watched } = restore;
  const isOpen = backup !== null || watched !== null;
  // While it runs there is no way out of the dialog, only of the page.
  const canClose = !isSending && (!watched || watched.job.state !== "running" || !!watched.lost);
  const close = () => {
    restore.close();
    onClose();
  };
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && canClose && close()}>
      <Dialog.Portal container={layers}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
        <Dialog.Content
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            opener.current = document.activeElement as HTMLElement | null;
            const content = e.currentTarget as HTMLElement;
            (content.querySelector<HTMLElement>("[role=switch]") ?? content).focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
          className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-24px)] w-[min(520px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-[5px] bg-panel-raised p-5 text-sm text-ink shadow-[0_24px_80px_#000] outline-none"
        >
          {watched ? (
            <Progress watched={watched} backups={backups} onAskAgain={restore.askAgain} onClose={close} />
          ) : backup ? (
            <Ask backup={backup} isSending={isSending} onSending={setSending} onStarted={restore.watch} />
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface AskProps {
  backup: Backup;
  isSending: boolean;
  onSending: (isSending: boolean) => void;
  onStarted: (job: RestoreJob, hasSafety: boolean) => void;
}

function Ask({ backup, isSending, onSending, onStarted }: AskProps) {
  const has = partsOf(backup);
  const [parts, setParts] = useState<ReadonlySet<SourceId>>(() => new Set(has));
  const [isSafe, setSafe] = useState(true);
  const [password, setPassword] = useState("");
  const [refusal, setRefusal] = useState<string | null>(null);

  const toggle = (id: SourceId, isOn: boolean) => {
    const next = new Set(parts);
    if (isOn) next.add(id);
    // Restoring nothing is nothing.
    else if (next.size > 1) next.delete(id);
    setParts(next);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!password || isSending) return;
    const given = password;
    setPassword("");
    setRefusal(null);
    onSending(true);
    try {
      onStarted(await startRestore(backup.id, { password: given, parts: has.filter((id) => parts.has(id)), safetyBackup: isSafe }), isSafe);
    } catch (error) {
      setRefusal(problemText(error, "The restore didn’t start. Wait a minute and try again."));
    }
    onSending(false);
  }

  return (
    <form onSubmit={submit}>
      <Dialog.Title className="text-[17px] font-semibold">Restore the backup {dataDate(backup)}?</Dialog.Title>
      <Dialog.Description asChild>
        <div className="mt-1.5 text-[15px] leading-snug text-ink-mid">
          {restoreLines(parts).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </Dialog.Description>
      <ul className="mt-3 border-b border-panel-line">
        {has.map((id) => (
          <li key={id} className="flex items-center justify-between gap-4 border-t border-panel-line py-1.5">
            <div>
              <p className="font-semibold">{SOURCE_NAMES[id]}</p>
              <p className="leading-snug text-ink-mid">{partLine(backup, id, parts.has(id))}</p>
            </div>
            <Switch label={`Restore ${SOURCE_NAMES[id].toLowerCase()}`} isOn={parts.has(id)} onChange={(isOn) => toggle(id, isOn)} />
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-4 py-2">
        <div>
          <p className="font-semibold">Make a backup of what is here first</p>
          {isSafe ? null : <p className="leading-snug text-lost">There is no way back then.</p>}
        </div>
        <Switch label="Make a backup of what is here first" isOn={isSafe} onChange={setSafe} />
      </div>
      <label className="mt-1 block">
        <span className="text-ink-dim">Your password</span>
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
        <Dialog.Cancel disabled={isSending} className={quietClass}>
          Cancel
        </Dialog.Cancel>
        <button type="submit" disabled={!password || isSending} className={dangerClass}>
          {isSending ? "Starting…" : "Restore"}
        </button>
      </div>
    </form>
  );
}

function Progress({ watched, backups, onAskAgain, onClose }: { watched: Watched; backups: Backup[]; onAskAgain: () => void; onClose: () => void }) {
  const { job, hasSafety, lost } = watched;
  const { logout } = useAuth();
  const router = useRouter();
  const safety = backups.find((b) => b.id === job.safetyBackupId);
  const title = job.state === "done" ? "Everything is restored." : job.state === "failed" ? "The restore didn’t work." : "Restoring";

  if (job.state !== "running") {
    return (
      <>
        <Dialog.Title className="text-[17px] font-semibold">{title}</Dialog.Title>
        <Dialog.Description asChild>
          <div role="status" className="mt-1.5 text-[15px] leading-snug text-ink-mid">
            {job.state === "failed" ? (
              <>
                {job.problem ? <p className="text-lost">{job.problem}</p> : null}
                <p className="mt-2 text-ink">{changedLine(job)}</p>
                {job.safetyBackupId ? (
                  <p className="mt-2">
                    The backup of what was here before is in the list, marked “Made before a restore”{safety ? `, ${when(safety.createdAt)}` : ""}.
                  </p>
                ) : null}
              </>
            ) : (
              <p>{job.mustSignIn ? "The accounts were replaced, so everybody signs in again, on Turn One Link too. You keep your email and password." : "Turn One is open again."}</p>
            )}
          </div>
        </Dialog.Description>
        <div className="mt-4 flex justify-end gap-2">
          {job.mustSignIn ? (
            <button
              type="button"
              onClick={() => {
                logout();
                router.push("/auth/login");
              }}
              className={mainButtonClass}
            >
              Sign in again
            </button>
          ) : (
            <button type="button" onClick={onClose} className={quietClass}>
              Close
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <Dialog.Title className="text-[17px] font-semibold">{title}</Dialog.Title>
      <Dialog.Description className="mt-1.5 text-[15px] leading-snug text-ink-mid">You can close this page, it goes on by itself.</Dialog.Description>
      <ol aria-live="polite" className="mt-3 border-b border-panel-line">
        {stepsOf(job, hasSafety).map((step) => (
          <li key={step.id} aria-current={step.state === "now" ? "step" : undefined} className={cn("flex justify-between gap-3 border-t border-panel-line py-1.5", step.state === "later" && "text-ink-dim", step.state === "now" && "font-semibold")}>
            <span>{step.words}</span>
            <span className={step.state === "done" ? "text-gained" : undefined}>{step.state === "done" ? "Done" : step.state === "now" ? "Now…" : ""}</span>
          </li>
        ))}
      </ol>
      {job.isClosed ? <p className="mt-2.5 text-ink">Turn One is closed for everybody.</p> : null}
      {lost ? (
        <>
          <p role="alert" className="mt-2.5 leading-snug text-lost">
            {lost}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={onClose} className={quietClass}>
              Close
            </button>
            <button type="button" onClick={onAskAgain} className={mainButtonClass}>
              Ask again
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}
