"use client";

import { useState } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { TextArea, TextField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { problemText } from "@/lib/admin/laps";
import { ANSWERS, CATEGORIES, checkQuestion, createQuestion, deleteQuestion, DIFFICULTIES, formOf, NEW_QUESTION, updateQuestion, type Question, type QuestionForm } from "@/lib/admin/trivia";
import { ADMIN_TRIVIA_PANELS } from "@/lib/workbench/levels";

import { DeleteLink, OutcomeLine, useShowOnPhone } from "../panel/parts";

interface QuestionPanelProps {
  id: string | null;
  question: Question | undefined;
  isListed: boolean;
  said: string | null;
  onSaved: (said: string, id: string | null) => void;
  onNew: () => void;
}

export function QuestionPanel({ id, question, isListed, said, onSaved, onNew }: QuestionPanelProps) {
  const top = useShowOnPhone(id, isListed);
  return (
    <Panel title={ADMIN_TRIVIA_PANELS.question} className="flex-1">
      <div ref={top} className="scroll-mt-24">
        <OutcomeLine outcome={said ? { text: said } : null} />
        {id === "new" || question ? (
          <Form question={question} onSaved={onSaved} />
        ) : !id ? (
          <div className="px-edge pb-3">
            <p className="text-ink-mid">Pick a question to change it, or write a new one.</p>
            <button type="button" onClick={onNew} className={`${buttonClass} mt-2`}>
              New question
            </button>
          </div>
        ) : (
          <PanelNote>{isListed ? "There is no question here. It may have been deleted." : "Loading the question…"}</PanelNote>
        )}
      </div>
    </Panel>
  );
}

/** A list the question already has something else in keeps it. */
const optionsOf = (list: string[], value: string) => (list.includes(value) ? list : [...list, value]).map((v) => ({ value: v, label: v }));

function Form({ question, onSaved }: { question: Question | undefined; onSaved: QuestionPanelProps["onSaved"] }) {
  const [form, setForm] = useState<QuestionForm>(question ? formOf(question) : NEW_QUESTION);
  const [isWorking, setWorking] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (part: Partial<QuestionForm>) => setForm((old) => ({ ...old, ...part }));

  async function run(action: () => Promise<void>, otherwise: string) {
    setWorking(true);
    setProblem(null);
    try {
      await action();
    } catch (error) {
      setProblem(problemText(error, otherwise));
    } finally {
      setWorking(false);
    }
  }

  function save() {
    const checked = checkQuestion(form);
    if ("problem" in checked) return setProblem(checked.problem);
    void run(async () => {
      if (question) {
        await updateQuestion(question.id, checked.question);
        onSaved("Saved. Everybody’s attempts on it are cleared.", question.id);
      } else {
        const made = await createQuestion(checked.question);
        onSaved("The question is added.", made?.id ?? null);
      }
    }, "It didn’t save. Try again.");
  }

  return (
    <div className="px-edge pb-3">
      <form
        className="space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <TextArea label="Question" value={form.question} onChange={(e) => set({ question: e.target.value })} />
        {ANSWERS.map((letter) => (
          <TextField key={letter} label={`Answer ${letter}`} value={form[`option${letter}`]} onChange={(e) => set({ [`option${letter}`]: e.target.value })} />
        ))}
        <div className="flex flex-wrap gap-2">
          <Select label="Right answer" value={form.correctAnswer} options={ANSWERS.map((a) => ({ value: a as string, label: a }))} onChange={(correctAnswer) => set({ correctAnswer })} />
          <Select label="Category" value={form.category} options={optionsOf(CATEGORIES, form.category)} onChange={(category) => set({ category })} />
          <Select label="Difficulty" value={form.difficulty} options={optionsOf(DIFFICULTIES, form.difficulty)} onChange={(difficulty) => set({ difficulty })} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <TextField label="Coins it pays" inputMode="numeric" value={form.coinsReward} onChange={(e) => set({ coinsReward: e.target.value })} />
          <TextField label="XP it gives" inputMode="numeric" value={form.experienceReward} onChange={(e) => set({ experienceReward: e.target.value })} />
        </div>
        {question ? <p className="leading-snug text-ink-dim">Saving clears everybody’s attempts on this question.</p> : null}
        <button type="submit" disabled={isWorking} className={mainButtonClass}>
          {isWorking ? "Saving…" : question ? "Save the question" : "Add the question"}
        </button>
      </form>
      <OutcomeLine outcome={problem ? { text: problem, isProblem: true } : null} className="px-0 pb-0 pt-2" />
      {question ? (
        <>
          <DeleteLink disabled={isWorking} onClick={() => setAsking(true)}>
            Delete the question
          </DeleteLink>
          <Confirm
            isOpen={isAsking}
            onOpenChange={setAsking}
            title="Delete this question?"
            text={`“${question.question}” is removed. This can’t be undone.`}
            action="Delete it"
            onConfirm={() =>
              void run(async () => {
                await deleteQuestion(question.id);
                onSaved("The question is deleted.", null);
              }, "It wasn’t deleted. Try again.")
            }
          />
        </>
      ) : null}
    </div>
  );
}
