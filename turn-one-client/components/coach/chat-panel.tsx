"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { buttonClass, linkClass, mainButtonClass } from "@/components/workbench/button";
import { fieldClass } from "@/components/workbench/field";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { cn } from "@/lib/utils";
import { COACH_PANELS } from "@/lib/workbench/levels";

import type { Coach } from "./use-coach";

const PROMPTS = [
  "Where am I losing time vs my best lap?",
  "How can I improve my braking in slow corners?",
  "Why is my throttle application inconsistent?",
  "What should I focus on next session?",
];

/** The conversation, with the box to type in at the bottom. */
export function ChatPanel({ coach }: { coach: Coach }) {
  const { sessionId, chatStatus, messages } = coach;
  const [draft, setDraft] = useState("");
  const isSending = chatStatus === "sending";
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Only the conversation moves, not the page around it.
    const box = end.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [messages.length, chatStatus]);

  const send = () => {
    const message = draft.trim();
    if (!message || !sessionId || isSending) return;
    setDraft("");
    void coach.send(message);
  };

  return (
    <Panel
      title={COACH_PANELS.chat}
      className="flex-1"
      tools={
        messages.length && chatStatus !== "locked" ? (
          <button type="button" onClick={coach.clear} className={toolClass}>
            Clear
          </button>
        ) : null
      }
    >
      {chatStatus === "locked" ? (
        <PanelNote>
          Asking the coach is part of Elite. Automatic tips come with Pro.{" "}
          <Link href="/pricing" className={linkClass}>
            See the plans
          </Link>
        </PanelNote>
      ) : !sessionId ? (
        <PanelNote>You can ask the coach once you have a session.</PanelNote>
      ) : (
        <div className="flex h-full flex-col">
          <div aria-live="polite" className="min-h-0 flex-1 overflow-y-auto">
            {messages.length ? (
              messages.map((m, i) => (
                <div key={i} className={cn("border-t border-panel-line px-edge py-2.5 first:border-0 first:pt-0.5", m.role === "user" && "bg-panel-raised")}>
                  <p className="font-semibold">{m.role === "user" ? "You" : "Coach"}</p>
                  <p className="mt-0.5 max-w-[72ch] whitespace-pre-wrap leading-snug text-ink-mid">{m.content}</p>
                </div>
              ))
            ) : (
              <>
                <PanelNote>Ask about the session you picked, or start with one of these.</PanelNote>
                <div className="flex flex-col items-start gap-1.5 px-edge pb-3">
                  {PROMPTS.map((prompt) => (
                    <button key={prompt} type="button" onClick={() => void coach.send(prompt)} className={cn(buttonClass, "h-auto min-h-10 py-1.5 text-left lg:h-auto lg:min-h-[30px]")}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </>
            )}
            {isSending ? <PanelNote>The coach is writing…</PanelNote> : null}
            {chatStatus === "error" ? (
              <p role="alert" className="px-edge pb-3 leading-snug text-lost">
                Your question didn’t get an answer. Send it again.
              </p>
            ) : null}
            <div ref={end} />
          </div>
          <form
            className="flex gap-1.5 border-t border-panel-line px-edge py-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Your question for the coach" placeholder="Ask the coach…" className={cn(fieldClass, "h-10 flex-1 lg:h-8")} />
            <button type="submit" disabled={!draft.trim() || isSending} className={mainButtonClass}>
              Send it
            </button>
          </form>
        </div>
      )}
    </Panel>
  );
}
