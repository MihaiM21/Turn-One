"use client";

import { useState } from "react";

import { buttonClass } from "@/components/workbench/button";
import { useFocus } from "@/hooks/use-focus";
import { FOCUSES, type FocusId } from "@/lib/focus";

/** For who joined before the question was asked. It goes away with the answer. */
export function FocusNotice() {
  const { choose } = useFocus();
  const [state, setState] = useState<"asking" | "saving" | "failed">("asking");
  const pick = (focus: FocusId) => {
    setState("saving");
    choose(focus).catch(() => setState("failed"));
  };
  return (
    <div className="screen mx-[var(--desk-gap)] mt-[var(--desk-gap)] flex flex-wrap items-center gap-x-4 gap-y-2 px-edge py-2.5">
      <p className="text-ink-mid">
        <strong className="font-semibold text-ink">What do you want to see first?</strong> {state === "failed" ? "That wasn’t saved. Try again." : "You can change it in Settings."}
      </p>
      <div className="flex flex-wrap gap-2">
        {FOCUSES.map((f) => (
          <button key={f.id} type="button" title={f.text} disabled={state === "saving"} onClick={() => pick(f.id)} className={buttonClass}>
            {f.name}
          </button>
        ))}
      </div>
    </div>
  );
}
