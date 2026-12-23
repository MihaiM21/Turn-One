"use client";

import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Select } from "@/components/workbench/select";
import { Switch } from "@/components/workbench/setting";
import { copyDatabase, type CopyRequest } from "@/lib/admin/backups";
import { problemText } from "@/lib/admin/laps";
import { cn } from "@/lib/utils";

const EMPTY = { host: "", port: "5432", database: "", username: "", password: "", ssl: "prefer" as CopyRequest["postgres"]["ssl"], url: "", token: "", own: "" };
const SSL = [
  { value: "prefer", label: "Prefer" },
  { value: "require", label: "Require" },
  { value: "disable", label: "Off" },
] as const;

/** Where the other database is. It is used once and kept nowhere. */
export function CopyForm({ onCopied }: { onCopied: () => void }) {
  const [isOpen, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [hasRaw, setRaw] = useState(false);
  const [isSending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const element = useRef<HTMLFormElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (isOpen) element.current?.querySelector("input")?.focus();
    else if (wasOpen.current) opener.current?.focus();
    wasOpen.current = isOpen;
  }, [isOpen]);

  // It is under the fields, and a low panel shows only those.
  const refused = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (refusal) refused.current?.scrollIntoView({ block: "nearest" });
  }, [refusal]);

  const close = () => {
    setOpen(false);
    setForm(EMPTY);
    setRefusal(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { host, port, database, username, password, ssl, url, token, own } = form;
    const what: CopyRequest = {
      password: own,
      postgres: { host: host.trim(), port: Number(port), database: database.trim(), username: username.trim(), password, ssl },
      ...(hasRaw ? { influx: { url: url.trim(), token } } : {}),
    };
    setForm((f) => ({ ...f, password: "", token: "", own: "" }));
    setRefusal(null);
    setSending(true);
    try {
      await copyDatabase(what);
      close();
      onCopied();
    } catch (error) {
      setRefusal(problemText(error, "The copy didn’t start. Try again."));
    }
    setSending(false);
  }

  if (!isOpen) {
    return (
      <button ref={opener} type="button" onClick={() => setOpen(true)} className={cn(buttonClass, "mt-2")}>
        Copy a database
      </button>
    );
  }

  const field = (name: keyof typeof EMPTY, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}, wide = false) => (
    <label className={cn("block min-w-0", wide ? "col-span-full" : "")}>
      <span className="text-ink-dim">{label}</span>
      <input
        required
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="none"
        {...props}
        value={form[name]}
        onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
        className="mt-0.5 block h-10 w-full rounded-[3px] bg-panel-raised px-2.5 text-ink lg:h-[30px]"
      />
    </label>
  );

  return (
    <form ref={element} onSubmit={submit} aria-label="Copy another database" className="mt-2.5 grid grid-cols-1 gap-x-2.5 gap-y-2 @[340px]:grid-cols-2">
      {field("host", "Host")}
      {field("port", "Port", { type: "number", min: 1, max: 65535 })}
      {field("database", "Database")}
      {field("username", "User")}
      {field("password", "Database password", { type: "password" })}
      <div>
        <span aria-hidden="true" className="block text-ink-dim">
          Encryption
        </span>
        <Select label="Encryption" hideLabel value={form.ssl} options={[...SSL]} onChange={(ssl) => setForm((f) => ({ ...f, ssl }))} className="mt-0.5 h-10 w-full lg:h-[30px] [&>select]:w-full" />
      </div>
      <div className="col-span-full flex items-center justify-between gap-3">
        <span className="font-semibold text-ink">Also its raw data</span>
        <Switch label="Also its raw data" isOn={hasRaw} onChange={setRaw} />
      </div>
      {hasRaw ? (
        <>
          {field("url", "InfluxDB address", { type: "url", placeholder: "https://…" }, true)}
          {field("token", "InfluxDB token", { type: "password" }, true)}
        </>
      ) : null}
      <div className="col-span-full border-t border-panel-line pt-2">{field("own", "Your own password", { type: "password", autoComplete: "current-password" })}</div>
      {refusal ? (
        <p ref={refused} role="alert" className="col-span-full leading-snug text-lost">
          {refusal}
        </p>
      ) : null}
      <div className="col-span-full flex gap-1.5">
        <button type="submit" disabled={isSending} className={mainButtonClass}>
          {isSending ? "Connecting…" : "Copy it"}
        </button>
        <button type="button" disabled={isSending} onClick={close} className={buttonClass}>
          Cancel
        </button>
      </div>
    </form>
  );
}
