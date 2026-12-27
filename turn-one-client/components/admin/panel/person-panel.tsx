"use client";

import { useState } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { TextArea, TextField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import { problemText } from "@/lib/admin/laps";
import { CREATOR_ROLE, deleteAccount, mailLink, PLANS, refillLine, ROLES, setAllowance, setCoins, setPlan, setRole, setTokens, type Account } from "@/lib/admin/users";
import { day, wholeNumber } from "@/lib/admin/words";
import { ADMIN_PANEL_PANELS } from "@/lib/workbench/levels";

import { DeleteLink, Facts, OutcomeLine, useShowOnPhone, type Outcome } from "./parts";

interface PersonPanelProps {
  id: string | null;
  account: Account | undefined;
  isListed: boolean;
  onChanged: () => void;
  onDeleted: (id: string) => void;
}

export function PersonPanel({ id, account, isListed, onChanged, onDeleted }: PersonPanelProps) {
  const top = useShowOnPhone(id, isListed);
  return (
    <Panel title={ADMIN_PANEL_PANELS.person} className="flex-1">
      <div ref={top} className="scroll-mt-24">
        {!id ? (
          <PanelNote>Pick an account to change it.</PanelNote>
        ) : !account ? (
          <PanelNote>{isListed ? "There is no account here. It may have been deleted." : "Loading the account…"}</PanelNote>
        ) : (
          <Person account={account} onChanged={onChanged} onDeleted={onDeleted} />
        )}
      </div>
    </Panel>
  );
}

const NOT_A_NUMBER = "Type a whole number, zero or more.";

function Person({ account, onChanged, onDeleted }: { account: Account; onChanged: () => void; onDeleted: (id: string) => void }) {
  const [plan, choosePlan] = useState(account.plan);
  const [role, chooseRole] = useState(account.role);
  const [tokens, typeTokens] = useState(String(account.tokens));
  const [coins, typeCoins] = useState(String(account.coins));
  const [allowance, typeAllowance] = useState(String(account.creatorTokenAllowance ?? 0));
  const [isWorking, setWorking] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const isCreator = role === CREATOR_ROLE;
  const numbers = { tokens: wholeNumber(tokens), coins: wholeNumber(coins), allowance: wholeNumber(allowance) };
  const isWrong = numbers.tokens === null || numbers.coins === null || (isCreator && numbers.allowance === null);

  /** Only what was changed is sent, one at a time, the role before the creator's allowance. */
  const changes: [string, () => Promise<void>][] = [];
  if (!isWrong) {
    if (plan !== account.plan) changes.push(["plan", () => setPlan(account.id, plan)]);
    if (role !== account.role) changes.push(["role", () => setRole(account.id, role)]);
    if (numbers.tokens !== account.tokens) changes.push(["tokens", () => setTokens(account.id, numbers.tokens!)]);
    if (numbers.coins !== account.coins) changes.push(["coins", () => setCoins(account.id, numbers.coins!)]);
    if (isCreator && numbers.allowance !== (account.creatorTokenAllowance ?? 0)) changes.push(["creator allowance", () => setAllowance(account.id, numbers.allowance || null)]);
  }

  async function save() {
    setWorking(true);
    setOutcome(null);
    const saved: string[] = [];
    let problem = "";
    for (const [name, send] of changes) {
      try {
        await send();
        saved.push(name);
      } catch (error) {
        problem = `The ${name} didn’t save. ${problemText(error, "Try again.")}`;
        break;
      }
    }
    setWorking(false);
    setOutcome({ text: [saved.length ? `Saved: ${saved.join(", ")}.` : "", problem].filter(Boolean).join(" "), isProblem: !!problem });
    onChanged();
  }

  async function remove() {
    setWorking(true);
    setOutcome(null);
    try {
      await deleteAccount(account.id);
      onDeleted(account.id);
    } catch (error) {
      setOutcome({ text: problemText(error, "The account wasn’t deleted. Try again."), isProblem: true });
      setWorking(false);
    }
  }

  const canMail = !!subject.trim() && !!message.trim();
  return (
    <div className="pb-3">
      <div className="px-edge">
        <p className="text-[1.15em] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">{account.username}</p>
        <Facts
          className="mt-1"
          facts={[
            ["Email", account.email],
            ["Joined", day(account.createdAt)],
            ["Last seen", account.lastLogin ? day(account.lastLogin) : "Never signed in"],
            ["Token refill", refillLine(account.lastTokenRefillDate)],
          ]}
        />
      </div>
      <form
        className="mt-3 grid grid-cols-2 gap-2.5 border-t border-panel-line px-edge pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (changes.length) void save();
        }}
      >
        <Select label="Plan" value={plan} options={PLANS.map((label, i) => ({ value: i, label }))} onChange={choosePlan} className="w-full justify-between" />
        <Select label="Role" value={role} options={ROLES.map((label, i) => ({ value: i, label }))} onChange={chooseRole} className="w-full justify-between" />
        <TextField label="Tokens" inputMode="numeric" value={tokens} onChange={(e) => typeTokens(e.target.value)} problem={numbers.tokens === null ? NOT_A_NUMBER : null} />
        <TextField label="Coins" inputMode="numeric" value={coins} onChange={(e) => typeCoins(e.target.value)} problem={numbers.coins === null ? NOT_A_NUMBER : null} />
        {isCreator ? (
          <TextField
            label="Creator allowance"
            inputMode="numeric"
            value={allowance}
            onChange={(e) => typeAllowance(e.target.value)}
            problem={numbers.allowance === null ? NOT_A_NUMBER : null}
            note="Tokens each month while they are a content creator. 0 means what their plan gives."
            className="col-span-2"
          />
        ) : null}
        <div className="col-span-2">
          <button type="submit" disabled={isWorking || !changes.length} className={mainButtonClass}>
            {isWorking ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
      <OutcomeLine outcome={outcome} className="pb-0 pt-2" />
      <div className="mt-3 space-y-2.5 border-t border-panel-line px-edge pt-3">
        <TextField label="Email subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <TextArea label="Email message" value={message} onChange={(e) => setMessage(e.target.value)} note="It opens in your own mail program, to send from there." />
        {canMail ? (
          <a href={mailLink(account.email, subject, message)} className={buttonClass}>
            Open the email
          </a>
        ) : (
          <button type="button" disabled className={buttonClass}>
            Open the email
          </button>
        )}
      </div>
      <div className="px-edge">
        <DeleteLink disabled={isWorking} onClick={() => setAsking(true)}>
          Delete the account
        </DeleteLink>
      </div>
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Delete ${account.username}?`}
        text={`The account of ${account.email} and everything that belongs to it are removed. This can’t be undone.`}
        action="Delete it"
        onConfirm={() => void remove()}
      />
    </div>
  );
}
