"use client";

import { format } from "date-fns";
import { useState, type FormEvent } from "react";

import { mainButtonClass } from "@/components/workbench/button";
import { TextField } from "@/components/workbench/field";
import { Panel } from "@/components/workbench/panel";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { getAuthToken } from "@/lib/auth-utils";
import { isNewEmail, serverSentence, updateUserProfile } from "@/lib/userService";
import { ACCOUNT_PANELS } from "@/lib/workbench/levels";

import type { Profile } from "./account-desk";
import { Said, type Answer } from "./said";

export function ProfilePanel({ profile, onSaved }: { profile: Profile; onSaved: () => void }) {
  const isAdmin = useIsAdmin();
  // Only what was typed is kept, so a reload of the account doesn't write over it.
  const [typed, setTyped] = useState<{ username?: string; email?: string }>({});
  const [password, setPassword] = useState("");
  const [isSaving, setSaving] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const username = typed.username ?? profile.username;
  const email = typed.email ?? profile.email;
  const hasNewEmail = isNewEmail(profile.email, email);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setAnswer(null);
    try {
      await updateUserProfile(getAuthToken() ?? "", { username, email, avatarUrl: profile.avatarUrl, ...(hasNewEmail ? { currentPassword: password } : {}) });
      setAnswer({ isProblem: false, text: "Saved." });
      setTyped({});
      onSaved();
    } catch (error) {
      setAnswer({ isProblem: true, text: serverSentence(error, "Your profile wasn’t saved. Try again.") });
    }
    setPassword("");
    setSaving(false);
  }

  return (
    <Panel title={ACCOUNT_PANELS.profile} className="flex-1">
      <div className="flex items-center gap-3 px-edge pb-3.5 pt-1">
        {profile.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- an address the driver's account holds, from anywhere
          <img src={profile.avatarUrl} alt="Your picture" className="size-14 flex-none rounded-key object-cover" />
        ) : (
          <span aria-hidden="true" className="grid size-14 flex-none place-items-center rounded-key bg-panel-raised text-xl font-semibold">
            {profile.username.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">{profile.username}</p>
          <p className="truncate text-ink-mid">{profile.email}</p>
          <p className="text-ink-dim">
            {profile.createdAt ? `Member since ${format(new Date(profile.createdAt), "d MMM yyyy")}` : null}
            {profile.isEmailConfirmed === undefined ? null : ` · ${profile.isEmailConfirmed ? "Email confirmed" : "Email not confirmed"}`}
          </p>
        </div>
      </div>
      <form onSubmit={save} className="max-w-[440px] space-y-3 px-edge pb-4">
        <TextField label="Username" autoComplete="nickname" value={username} onChange={(e) => setTyped({ ...typed, username: e.target.value })} />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          disabled={isAdmin}
          note={isAdmin ? "An admin’s email address can’t be changed here." : "A new address asks for your password."}
          onChange={(e) => setTyped({ ...typed, email: e.target.value })}
        />
        {hasNewEmail ? (
          <TextField label="Your password" type="password" autoComplete="current-password" note="Needed to change your email address." value={password} onChange={(e) => setPassword(e.target.value)} />
        ) : null}
        <button type="submit" disabled={isSaving || (hasNewEmail && !password)} className={mainButtonClass}>
          {isSaving ? "Saving…" : "Save changes"}
        </button>
        <Said answer={answer} />
      </form>
    </Panel>
  );
}
