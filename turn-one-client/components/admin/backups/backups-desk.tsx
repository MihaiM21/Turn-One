"use client";

import { useEffect, useState } from "react";

import { AdminsOnly } from "@/components/admin/laps/admins-only";
import { useAnswer } from "@/components/admin/laps/use-answer";
import { Desk } from "@/components/workbench/desk";
import { getBackups, type Backup, type SourceId } from "@/lib/admin/backups";
import { BACKUPS_LAYOUTS, BACKUPS_PANELS, type BackupsPanelId } from "@/lib/workbench/levels";

import { BackupsPanel } from "./backups-panel";
import { BringPanel, useUpload } from "./bring-panel";
import { RestoreDialog } from "./restore-dialog";
import { SourcesPanel } from "./sources-panel";
import { useRestore } from "./use-restore";

const IDS = Object.keys(BACKUPS_PANELS) as BackupsPanelId[];

/** Everything Turn One keeps, in one file: to download, to bring in and to put back. */
export function BackupsDesk() {
  return (
    <AdminsOnly title={BACKUPS_PANELS.backups}>
      <Backups />
    </AdminsOnly>
  );
}

function Backups() {
  const overview = useAnswer("backups", getBackups);
  /** For the next backup only, and not kept. */
  const [leftOut, setLeftOut] = useState<ReadonlySet<SourceId>>(new Set());

  const isRunning = overview.data?.backups.some((b) => b.state === "running" || b.state === "checking") ?? false;
  const { kept, reload } = overview;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setTimeout(reload, 2000);
    return () => clearTimeout(timer);
  }, [isRunning, kept, reload]);

  // A file that has just arrived is a new row.
  const isSent = useUpload().is === "sent";
  useEffect(() => {
    if (isSent) reload();
  }, [isSent, reload]);

  const [restoring, setRestoring] = useState<Backup | null>(null);
  // With the accounts replaced, asking anything more would only sign the admin out before the end is read.
  const restore = useRestore((job) => !job.mustSignIn && reload());

  const panel = (id: BackupsPanelId) => {
    if (id === "backups") return { node: <BackupsPanel overview={overview} leftOut={leftOut} onRestore={setRestoring} /> };
    if (id === "bring") return { node: <BringPanel onCopied={reload} /> };
    return { node: <SourcesPanel overview={overview} leftOut={leftOut} onLeftOut={setLeftOut} /> };
  };
  return (
    <>
      <Desk page="admin-backups" ids={IDS} names={BACKUPS_PANELS} layouts={BACKUPS_LAYOUTS} panel={panel} />
      <RestoreDialog backup={restoring} restore={restore} backups={overview.data?.backups ?? []} onClose={() => setRestoring(null)} />
    </>
  );
}
