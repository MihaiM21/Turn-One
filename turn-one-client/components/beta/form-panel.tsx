"use client";

import { format } from "date-fns";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { TextArea } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import {
  BETA_INPUTS,
  BETA_NOTE_MAX,
  BETA_PLATFORMS,
  BETA_SIMS,
  getMyBetaApplication,
  saveMyBetaApplication,
  type BetaApplication,
  type BetaApplicationInput,
  type BetaStatus,
} from "@/lib/simracing/api";
import { BETA_PANELS } from "@/lib/workbench/levels";

const STATUS: Record<BetaStatus, { title: string; text: string }> = {
  pending: { title: "Application received", text: "We’re picking 20–50 drivers for the closed beta starting January 2027. The decision will show up here." },
  accepted: { title: "You’re in the beta", text: "Install Turn One Link, pair it with this account and drive a few laps. They show up in your sessions." },
  declined: { title: "Not this round", text: "The first wave is small, so we couldn’t take everyone. Your answers stay on file if more spots open." },
};

const named = <T extends string>(options: { value: T; label: string }[], value: T) => options.find((o) => o.value === value)?.label ?? value;

export function FormPanel() {
  const answer = useAnswer("beta", getMyBetaApplication);
  const [isEditing, setEditing] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const application = answer.data;

  return (
    <Panel title={BETA_PANELS.form} className="flex-1">
      {answer.error ? (
        <>
          <p role="alert" className="px-edge pb-2 leading-snug text-lost">
            {answer.error instanceof Error ? answer.error.message : "Your application didn’t load."}
          </p>
          <div className="px-edge pb-3">
            <button type="button" onClick={answer.reload} className={buttonClass}>
              Try again
            </button>
          </div>
        </>
      ) : application === undefined ? (
        <PanelNote>Loading your application…</PanelNote>
      ) : (
        <>
          {application ? (
            <Sent
              application={application}
              isEditing={isEditing}
              onEdit={() => {
                setSaid(null);
                setEditing(true);
              }}
            />
          ) : null}
          {said ? (
            <p role="status" className="px-edge pb-3 font-semibold">
              {said}
            </p>
          ) : null}
          {!application || isEditing ? (
            <Form
              application={application}
              onCancel={() => setEditing(false)}
              onSave={async (input) => {
                const saved = await saveMyBetaApplication(input);
                answer.put(saved);
                setEditing(false);
                setSaid(application ? "Your answers are updated." : "Your application is sent.");
              }}
            />
          ) : null}
        </>
      )}
    </Panel>
  );
}

function Sent({ application, isEditing, onEdit }: { application: BetaApplication; isEditing: boolean; onEdit: () => void }) {
  const status = STATUS[application.status];
  const answers = [
    ["Sims", application.sims.map((s) => named(BETA_SIMS, s)).join(", ")],
    ["Platform", named(BETA_PLATFORMS, application.platform)],
    ["Input", named(BETA_INPUTS, application.input)],
    ["Applied", format(new Date(application.createdAt), "d MMM yyyy")],
  ];
  return (
    <div className="pb-3">
      <div className="px-edge pb-2">
        <p className="font-semibold">{status.title}</p>
        <p className="mt-0.5 max-w-[56ch] text-pretty leading-snug text-ink-mid">{status.text}</p>
      </div>
      <dl>
        {answers.map(([name, value]) => (
          <div key={name} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 border-t border-panel-line px-edge py-2">
            <dt className="text-ink-dim">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-1.5 border-t border-panel-line px-edge pt-3">
        {application.status === "accepted" ? (
          <Link href="/simracing/download" className={mainButtonClass}>
            Get Turn One Link
          </Link>
        ) : null}
        {isEditing ? null : (
          <button type="button" onClick={onEdit} className={buttonClass}>
            Change your answers
          </button>
        )}
      </div>
    </div>
  );
}

function Form({ application, onSave, onCancel }: { application: BetaApplication | null; onSave: (input: BetaApplicationInput) => Promise<void>; onCancel: () => void }) {
  const [input, setInput] = useState<BetaApplicationInput>(() => ({
    sims: application?.sims ?? [],
    platform: application?.platform ?? "pc",
    input: application?.input ?? "wheel",
    note: application?.note ?? "",
  }));
  const [isSaving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const note = input.note ?? "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!input.sims.length) return setProblem("Pick at least one sim.");
    setSaving(true);
    setProblem(null);
    try {
      await onSave({ ...input, note: note.trim() || null });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Your application wasn’t saved. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const question = "px-edge pb-1 font-medium text-ink-mid";
  return (
    <form onSubmit={submit} className={application ? "border-t border-panel-line pt-3" : undefined}>
      {application ? <PanelNote>Your status doesn’t change when you edit.</PanelNote> : null}
      <p className={question}>Which sims do you drive?</p>
      <Choices isAnswer label="Which sims do you drive?">
        {BETA_SIMS.map((o) => (
          <Choice
            key={o.value}
            name={o.label}
            isOn={input.sims.includes(o.value)}
            onClick={() => setInput({ ...input, sims: input.sims.includes(o.value) ? input.sims.filter((s) => s !== o.value) : [...input.sims, o.value] })}
          />
        ))}
      </Choices>
      <p className={question}>Platform</p>
      <Choices isAnswer label="Platform">
        {BETA_PLATFORMS.map((o) => (
          <Choice key={o.value} name={o.label} isOn={input.platform === o.value} onClick={() => setInput({ ...input, platform: o.value })} />
        ))}
      </Choices>
      <p className={question}>Input</p>
      <Choices isAnswer label="Input">
        {BETA_INPUTS.map((o) => (
          <Choice key={o.value} name={o.label} isOn={input.input === o.value} onClick={() => setInput({ ...input, input: o.value })} />
        ))}
      </Choices>
      <div className="max-w-[620px] space-y-2.5 px-edge pb-3">
        <TextArea
          label="Anything else? (optional)"
          value={note}
          maxLength={BETA_NOTE_MAX}
          onChange={(e) => setInput({ ...input, note: e.target.value })}
          placeholder="Leagues you race in, what you want from telemetry, your rig…"
          note={`${note.length} of ${BETA_NOTE_MAX}`}
        />
        {problem ? (
          <p role="alert" className="leading-snug text-lost">
            {problem}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          <button type="submit" disabled={isSaving} className={mainButtonClass}>
            {isSaving ? "Saving…" : application ? "Save your answers" : "Send it"}
          </button>
          {application ? (
            <button type="button" disabled={isSaving} onClick={onCancel} className={buttonClass}>
              Cancel
            </button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
