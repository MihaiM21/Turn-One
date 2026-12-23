"use client";

import { useState } from "react";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { getQuestions } from "@/lib/admin/trivia";
import { ADMIN_TRIVIA_LAYOUTS, ADMIN_TRIVIA_PANELS, type AdminTriviaPanelId } from "@/lib/workbench/levels";

import { QuestionPanel } from "./question-panel";
import { QuestionsPanel } from "./questions-panel";

const IDS = Object.keys(ADMIN_TRIVIA_PANELS) as AdminTriviaPanelId[];

export function AdminTriviaDesk() {
  return (
    <AdminsOnly title={ADMIN_TRIVIA_PANELS.questions}>
      <Trivia />
    </AdminsOnly>
  );
}

function Trivia() {
  const [search, write] = useAddress();
  const picked = search.get("question");
  const questions = useAnswer("questions", getQuestions);
  /** What saving or deleting did, kept while the panel moves to another question. */
  const [said, setSaid] = useState<string | null>(null);

  const panel = (id: AdminTriviaPanelId) => {
    if (id === "questions") {
      const filters = { search: search.get("search") ?? "", category: search.get("category") ?? "", difficulty: search.get("difficulty") ?? "" };
      return {
        node: (
          <QuestionsPanel
            questions={questions}
            filters={filters}
            write={write}
            picked={picked}
            onPick={(question) => {
              setSaid(null);
              write({ question });
            }}
          />
        ),
      };
    }
    const question = questions.data?.find((q) => q.id === picked);
    return {
      node: (
        <QuestionPanel
          // A new form once the picked question has been read.
          key={`${picked} ${question ? "read" : ""}`}
          id={picked}
          question={question}
          isListed={!!questions.data}
          said={said}
          onSaved={(text, savedId) => {
            setSaid(text);
            write({ question: savedId });
            questions.reload();
          }}
          onNew={() => {
            setSaid(null);
            write({ question: "new" });
          }}
        />
      ),
    };
  };
  return <Desk page="admin-trivia" ids={IDS} names={ADMIN_TRIVIA_PANELS} layouts={ADMIN_TRIVIA_LAYOUTS} panel={panel} />;
}
