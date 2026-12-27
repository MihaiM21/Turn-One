"use client";

import { useState, type FormEvent } from "react";

import { mainButtonClass } from "@/components/workbench/button";
import { TextField } from "@/components/workbench/field";
import { Panel } from "@/components/workbench/panel";
import { passwordProblem, SHORTEST_PASSWORD } from "@/lib/account";
import { getAuthToken } from "@/lib/auth-utils";
import { changeUserPassword, serverSentence } from "@/lib/userService";
import { ACCOUNT_PANELS } from "@/lib/workbench/levels";

import { Said, type Answer } from "./said";

const EMPTY = { currentPassword: "", newPassword: "", confirmPassword: "" };

export function PasswordPanel({ email }: { email: string }) {
  const [typed, setTyped] = useState(EMPTY);
  const [isSaving, setSaving] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const set = (change: Partial<typeof EMPTY>) => setTyped((old) => ({ ...old, ...change }));

  async function change(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(typed.newPassword, typed.confirmPassword);
    if (problem) return setAnswer({ isProblem: true, text: problem });
    setSaving(true);
    setAnswer(null);
    try {
      await changeUserPassword(getAuthToken() ?? "", typed);
      setAnswer({ isProblem: false, text: "Your password is changed. Every other browser is signed out; Turn One Link stays signed in." });
      setTyped(EMPTY);
    } catch (error) {
      setAnswer({ isProblem: true, text: serverSentence(error, "Your password wasn’t changed. Try again.") });
      set({ currentPassword: "" });
    }
    setSaving(false);
  }

  return (
    <Panel title={ACCOUNT_PANELS.password} className="flex-1">
      <form onSubmit={change} className="max-w-[440px] space-y-3 px-edge pb-4 pt-1">
        {/* For password managers: which account this is. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <TextField label="Current password" type="password" autoComplete="current-password" value={typed.currentPassword} onChange={(e) => set({ currentPassword: e.target.value })} />
        <TextField label="New password" type="password" autoComplete="new-password" note={`At least ${SHORTEST_PASSWORD} characters.`} value={typed.newPassword} onChange={(e) => set({ newPassword: e.target.value })} />
        <TextField label="The new one again" type="password" autoComplete="new-password" value={typed.confirmPassword} onChange={(e) => set({ confirmPassword: e.target.value })} />
        <button type="submit" disabled={isSaving || !typed.currentPassword || !typed.newPassword} className={mainButtonClass}>
          {isSaving ? "Changing…" : "Change password"}
        </button>
        <Said answer={answer} />
      </form>
    </Panel>
  );
}
