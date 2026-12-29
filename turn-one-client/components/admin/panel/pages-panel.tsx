"use client";

import { useState } from "react";

import { buttonClass } from "@/components/workbench/button";
import { TextField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Switch } from "@/components/workbench/setting";
import type { useAnswer } from "@/hooks/use-answer";
import type { PageStatusData } from "@/lib/adminService";
import { problemText } from "@/lib/admin/laps";
import { putPageStatus } from "@/lib/admin/users";
import { ADMIN_PANEL_PANELS } from "@/lib/workbench/levels";

import { LoadProblem, OutcomeLine, type Outcome } from "./parts";

export function PagesPanel({ pages }: { pages: ReturnType<typeof useAnswer<PageStatusData[]>> }) {
  return (
    <Panel title={ADMIN_PANEL_PANELS.pages} className="flex-1">
      <LoadProblem error={pages.error} otherwise="The pages didn’t load." onRetry={pages.reload} />
      {!pages.data ? (
        pages.error ? null : <PanelNote>Loading pages…</PanelNote>
      ) : !pages.data.length ? (
        <PanelNote>No page can be closed yet.</PanelNote>
      ) : (
        <ul>
          {pages.data.map((page) => (
            <Page key={page.pageSlug} page={page} onPut={(next) => pages.put(pages.data!.map((p) => (p.pageSlug === next.pageSlug ? next : p)))} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Page({ page, onPut }: { page: PageStatusData; onPut: (page: PageStatusData) => void }) {
  const stored = page.maintenanceMessage ?? "";
  const [message, setMessage] = useState(stored);
  const [isWorking, setWorking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const name = `/${page.pageSlug}`;

  async function save(isDisabled: boolean) {
    setWorking(true);
    setOutcome(null);
    try {
      const next = await putPageStatus(page.pageSlug, isDisabled, message);
      onPut(next);
      setOutcome({ text: isDisabled !== page.isDisabled ? `${name} is now ${next.isDisabled ? "closed for maintenance" : "open"}.` : "Message saved." });
    } catch (error) {
      setOutcome({ text: problemText(error, `${name} didn’t change. Try again.`), isProblem: true });
    } finally {
      setWorking(false);
    }
  }

  return (
    <li className="border-t border-panel-line py-2 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-3 px-edge">
        <p className="min-w-0">
          <span className="font-semibold text-ink">{name}</span>{" "}
          <span className={page.isDisabled ? "text-lost" : "text-ink-dim"}>{page.isDisabled ? "Closed for maintenance" : "Open"}</span>
        </p>
        <Switch label={`Close ${name} for maintenance`} isOn={page.isDisabled} onChange={(isOn) => !isWorking && void save(isOn)} />
      </div>
      <div className="flex items-end gap-1.5 px-edge">
        <TextField label={<span className="sr-only">Maintenance message for {name}</span>} placeholder="Message while closed (optional)" value={message} onChange={(e) => setMessage(e.target.value)} className="flex-1 [&>label]:mb-0" />
        {page.isDisabled && message !== stored ? (
          <button type="button" disabled={isWorking} onClick={() => void save(true)} className={buttonClass}>
            Save message
          </button>
        ) : null}
      </div>
      <OutcomeLine outcome={outcome} className="pb-0 pt-1" />
    </li>
  );
}
