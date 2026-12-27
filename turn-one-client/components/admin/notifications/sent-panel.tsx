"use client";

import { useState } from "react";

import { Choice, Choices } from "@/components/workbench/choices";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { count, problemText } from "@/lib/admin/laps";
import { audienceLine, deleteNotification, findSent, typeName, TYPES, type SentNotification } from "@/lib/admin/notifications";
import { day, dayAndTime } from "@/lib/admin/words";
import { ADMIN_NOTIFICATIONS_PANELS } from "@/lib/workbench/levels";

import { DeleteLink, LoadProblem, OutcomeLine, Search, type Outcome } from "../panel/parts";

const COLUMNS: Column<SentNotification>[] = [
  { title: "Title", isName: true, value: (n) => n.title, cell: (n) => <span className="inline-block max-w-[20ch] truncate text-left align-middle font-semibold @[560px]:max-w-[34ch]">{n.title}</span> },
  { title: "To", isName: true, cell: (n) => <span className="block max-w-[22ch] truncate">{audienceLine(n)}</span>, className: "w-full" },
  { title: "Kind", isName: true, cell: (n) => typeName(n.type), className: "hidden @[480px]:table-cell" },
  { title: "Sent", value: (n) => n.createdAt, cell: (n) => day(n.createdAt) },
];

interface SentPanelProps {
  sent: ReturnType<typeof useAnswer<SentNotification[]>>;
  search: string;
  type: string;
  picked: string | null;
  write: (changes: Record<string, string | null>) => void;
}

export function SentPanel({ sent, search, type, picked, write }: SentPanelProps) {
  const [isAsking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const all = sent.data;
  const found = all ? findSent(all, search, type) : [];
  const shown = all?.find((n) => n.id === picked);

  async function remove(id: string) {
    setOutcome(null);
    try {
      await deleteNotification(id);
      write({ notification: null });
      setOutcome({ text: "Deleted." });
      sent.reload();
    } catch (error) {
      setOutcome({ text: problemText(error, "It wasn’t deleted. Try again."), isProblem: true });
    }
  }

  return (
    <Panel title={ADMIN_NOTIFICATIONS_PANELS.sent} className="flex-1" tools={<Search label="Find a title or message" placeholder="Title or message" value={search} onSearch={(typed) => write({ search: typed })} />}>
      {all?.length ? (
        <>
          <p className="px-edge pb-2 text-[1.07em] text-ink">
            {count(all.length, "notification")}, {all.filter((n) => n.targetAudience === "ALL").length} of them to everybody.
          </p>
          <Choices label="Which kind">
            <Choice isOn={!type} onClick={() => write({ type: null })} name="All" number={all.length} />
            {TYPES.map((t) => (
              <Choice key={t.value} isOn={type === t.value} onClick={() => write({ type: t.value })} name={t.label} number={all.filter((n) => n.type === t.value).length} />
            ))}
          </Choices>
        </>
      ) : null}
      <OutcomeLine outcome={outcome} />
      {shown ? (
        <div className="mb-2 border-y border-panel-line px-edge py-2.5">
          <p className="font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{shown.title}</p>
          <p className="mt-1 max-w-[70ch] whitespace-pre-wrap leading-snug text-ink-mid [overflow-wrap:anywhere]">{shown.message}</p>
          <p className="mt-1.5 leading-snug text-ink-dim">
            {typeName(shown.type)}, to {audienceLine(shown)}, by {shown.createdByUsername} on {dayAndTime(shown.createdAt)}
          </p>
          <DeleteLink onClick={() => setAsking(true)}>Delete the notification</DeleteLink>
        </div>
      ) : null}
      <LoadProblem error={sent.error} otherwise="The notifications didn’t load." onRetry={sent.reload} />
      {!all ? (
        sent.error ? null : <PanelNote>Loading notifications…</PanelNote>
      ) : !all.length ? (
        <PanelNote>Nothing has been sent yet.</PanelNote>
      ) : !found.length ? (
        <PanelNote>No notification matches this.</PanelNote>
      ) : (
        <DataTable
          columns={COLUMNS}
          rows={found}
          rowKey={(n) => n.id}
          isPicked={(n) => n.id === picked}
          onPick={(n) => {
            setOutcome(null);
            write({ notification: n.id === picked ? null : n.id });
          }}
          pickLabel={(n) => `Read ${n.title}`}
        />
      )}
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title="Delete this notification?"
        text={`“${shown?.title}” disappears from everybody’s list. This can’t be undone.`}
        action="Delete it"
        onConfirm={() => shown && void remove(shown.id)}
      />
    </Panel>
  );
}
