"use client";

import { useState } from "react";

import { mainButtonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { TextArea, TextField } from "@/components/workbench/field";
import { Panel } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { problemText } from "@/lib/admin/laps";
import { draftProblem, EMPTY_DRAFT, PLAN_KEYS, ROLE_KEYS, sendNotification, TYPES, type Audience, type Draft } from "@/lib/admin/notifications";
import { ADMIN_NOTIFICATIONS_PANELS } from "@/lib/workbench/levels";

import { OutcomeLine, type Outcome } from "../panel/parts";

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: "ALL", label: "Everybody" },
  { value: "PLAN", label: "Some plans" },
  { value: "ROLE", label: "Some roles" },
];

export function WritePanel({ onSent }: { onSent: () => void }) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [isSending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const change = (part: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...part }));
    setOutcome(null);
  };

  async function send() {
    const problem = draftProblem(draft);
    if (problem) return setOutcome({ text: problem, isProblem: true });
    setSending(true);
    setOutcome(null);
    try {
      const answer = await sendNotification(draft);
      if (!answer?.success) throw new Error(answer?.message);
      setDraft(EMPTY_DRAFT);
      setOutcome({ text: "Sent." });
      onSent();
    } catch (error) {
      setOutcome({ text: problemText(error, "It wasn’t sent. Try again."), isProblem: true });
    } finally {
      setSending(false);
    }
  }

  const picks = draft.audience === "PLAN" ? ("plans" as const) : draft.audience === "ROLE" ? ("roles" as const) : null;
  return (
    <Panel title={ADMIN_NOTIFICATIONS_PANELS.write} className="flex-1">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="pb-3"
      >
        <div className="space-y-2.5 px-edge">
          <TextField label="Title" value={draft.title} onChange={(e) => change({ title: e.target.value })} />
          <TextArea label="Message" rows={5} value={draft.message} onChange={(e) => change({ message: e.target.value })} />
          <div className="flex flex-wrap gap-2">
            <Select label="Kind" value={draft.type} options={[...TYPES]} onChange={(type) => change({ type })} />
            <Select label="To" value={draft.audience} options={AUDIENCES} onChange={(audience) => change({ audience })} />
          </div>
        </div>
        {picks ? (
          <Choices isAnswer label={picks === "plans" ? "Which plans" : "Which roles"} className="pb-0 pt-2.5">
            {(picks === "plans" ? PLAN_KEYS : ROLE_KEYS).map((k) => {
              const isOn = draft[picks].includes(k.value);
              return <Choice key={k.value} isOn={isOn} name={k.label} onClick={() => change({ [picks]: isOn ? draft[picks].filter((v) => v !== k.value) : [...draft[picks], k.value] })} />;
            })}
          </Choices>
        ) : null}
        <div className="px-edge pt-3">
          <button type="submit" disabled={isSending} className={mainButtonClass}>
            {isSending ? "Sending…" : "Send it"}
          </button>
        </div>
      </form>
      <OutcomeLine outcome={outcome} />
    </Panel>
  );
}
