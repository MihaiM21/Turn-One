"use client";

import { useEffect, useState } from "react";

import { AdminsOnly } from "@/components/admin/laps/admins-only";
import { useAnswer } from "@/components/admin/laps/use-answer";
import { Desk } from "@/components/workbench/desk";
import { getBackups, type SourceId } from "@/lib/admin/backups";
import { BACKUPS_LAYOUTS, BACKUPS_PANELS, type BackupsPanelId } from "@/lib/workbench/levels";

import { BackupsPanel } from "./backups-panel";
import { SourcesPanel } from "./sources-panel";

const IDS = Object.keys(BACKUPS_PANELS) as BackupsPanelId[];

/** Everything Turn One keeps, in one file to download. */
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

  const isRunning = overview.data?.backups.some((b) => b.state === "running") ?? false;
  const { kept, reload } = overview;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setTimeout(reload, 2000);
    return () => clearTimeout(timer);
  }, [isRunning, kept, reload]);

  const panel = (id: BackupsPanelId) => ({
    node: id === "backups" ? <BackupsPanel overview={overview} leftOut={leftOut} /> : <SourcesPanel overview={overview} leftOut={leftOut} onLeftOut={setLeftOut} />,
  });
  return <Desk page="admin-backups" ids={IDS} names={BACKUPS_PANELS} layouts={BACKUPS_LAYOUTS} panel={panel} />;
}
