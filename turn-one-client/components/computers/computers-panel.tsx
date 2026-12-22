"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { formatLastSeen, isOnline } from "@/components/dashboard/shell/link-status-pill";
import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { SimApiError } from "@/lib/simracing/api";
import { approvePairing, getPairing, listDevices, normalizeUserCode, revokeDevice, type LinkDevice, type PendingPairing } from "@/lib/simracing/devices";
import { COMPUTERS_PANELS } from "@/lib/workbench/levels";

import { CodeField, readCode } from "./code-field";

type Step = { is: "typing"; problem?: string } | { is: "looking" } | { is: "asking"; pairing: PendingPairing } | { is: "approving"; pairing: PendingPairing } | { is: "done"; computer: string };

/** Link collects its keys the next time it asks, a few seconds after the approval. */
const LOOK_AGAIN_MS = [3000, 7000, 15000];

/** Which computer a code is for. */
async function lookUp(code: string): Promise<Step> {
  try {
    const pairing = await getPairing(code);
    return pairing.approved ? { is: "done", computer: pairing.deviceName } : { is: "asking", pairing };
  } catch (error) {
    const isUnknown = error instanceof SimApiError && error.status === 404;
    return { is: "typing", problem: isUnknown ? "That code has run out or isn’t right. Ask Link for a new one: click Sign in there again." : "The code couldn’t be checked. Try again." };
  }
}

/** Signs Turn One Link in on a computer with the code it shows, and out again. */
export function ComputersPanel({ given }: { /** The code in the address, when Link opened the page. */ given: string }) {
  const [code, setCode] = useState(() => readCode(given));
  const [step, setStep] = useState<Step>(() => ({ is: normalizeUserCode(code) ? "looking" : "typing" }));
  const [devices, setDevices] = useState<LinkDevice[] | null | undefined>(null);
  const [leaving, setLeaving] = useState<LinkDevice | null>(null);

  const reload = useCallback(() => {
    listDevices().then(setDevices, () => setDevices((old) => old ?? undefined));
  }, []);

  useEffect(() => {
    reload();
    const full = normalizeUserCode(readCode(given));
    if (full) void lookUp(full).then(setStep);
  }, [given, reload]);

  const isDone = step.is === "done";
  useEffect(() => {
    if (!isDone) return;
    const timers = LOOK_AGAIN_MS.map((ms) => setTimeout(reload, ms));
    return () => timers.forEach(clearTimeout);
  }, [isDone, reload]);

  async function approve(pairing: PendingPairing) {
    setStep({ is: "approving", pairing });
    try {
      await approvePairing(pairing.userCode);
      setStep({ is: "done", computer: pairing.deviceName });
    } catch {
      setStep({ is: "typing", problem: "That didn’t work. Ask Link for a new code and try again." });
    }
  }

  async function signOut(device: LinkDevice) {
    try {
      await revokeDevice(device.id);
      toast.success(`Link is signed out on ${device.name}.`);
    } catch {
      toast.error("That didn’t work. Try again.");
    }
    reload();
  }

  const again = () => {
    setCode("");
    setStep({ is: "typing" });
  };

  const columns: Column<LinkDevice>[] = [
    { title: "Computer", isName: true, value: (d) => d.name, cell: (d) => <b className="font-semibold">{d.name}</b> },
    { title: "Last seen", isName: true, value: (d) => (d.lastSeenAt ? Date.parse(d.lastSeenAt) : null), cell: (d) => (isOnline(d) ? <span className="font-semibold text-gained">Now</span> : formatLastSeen(d.lastSeenAt)) },
    { title: "Version", value: (d) => d.appVersion, cell: (d) => d.appVersion ?? <None />, className: "hidden @[420px]:table-cell" },
    {
      title: "Sign out",
      hideTitle: true,
      cell: (d) => (
        <button type="button" aria-label={`Sign out ${d.name}`} onClick={() => setLeaving(d)} className="my-1 h-8 rounded-[3px] bg-panel-raised px-2.5 font-sans text-[13px] font-semibold hover:bg-panel-active lg:h-6">
          Sign out
        </button>
      ),
    },
  ];

  return (
    <Panel title={COMPUTERS_PANELS.computers} className="flex-1">
      <div aria-live="polite" className="px-3 pb-5 pt-0.5">
        {step.is === "done" ? (
          <>
            <p className="text-pretty text-[1.07em] leading-snug text-ink-mid">
              <strong className="font-semibold text-ink">{step.computer} is signed in.</strong> You can go back to Link: it does the rest by itself.
            </p>
            <button type="button" onClick={again} className={`${buttonClass} mt-3`}>
              Add another computer
            </button>
          </>
        ) : step.is === "asking" || step.is === "approving" ? (
          <>
            <p className="text-pretty text-[1.07em] leading-snug text-ink-mid">
              <strong className="font-semibold text-ink">Sign Link in on {step.pairing.deviceName}?</strong> It asked {formatLastSeen(step.pairing.createdAt)}
              {step.pairing.appVersion ? `, version ${step.pairing.appVersion}` : ""}. Say yes only if you see {step.pairing.userCode} on your own screen right now.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button type="button" disabled={step.is === "approving"} onClick={() => void approve(step.pairing)} className={mainButtonClass}>
                {step.is === "approving" ? "Signing in…" : "Sign it in"}
              </button>
              <button type="button" disabled={step.is === "approving"} onClick={again} className={buttonClass}>
                It isn’t mine
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 max-w-[52ch] text-pretty text-[1.07em] leading-snug text-ink-mid">Type the code Link shows to sign it in. Link never sees your password.</p>
            <CodeField
              code={code}
              isBusy={step.is === "looking"}
              onChange={(next) => {
                const full = normalizeUserCode(next);
                setCode(next);
                setStep({ is: full ? "looking" : "typing" });
                if (full) void lookUp(full).then(setStep);
              }}
            />
            <p className={`mt-2.5 text-pretty leading-snug ${step.is === "typing" && step.problem ? "font-semibold text-lost" : "text-ink-dim"}`}>
              {step.is === "looking" ? "Checking the code…" : (step.problem ?? "In Link, click Sign in and the code comes up.")}
            </p>
          </>
        )}
      </div>
      {devices === null ? (
        <PanelNote>Loading your computers…</PanelNote>
      ) : devices === undefined ? (
        <PanelNote>Your computers didn’t load. Open the page again in a minute.</PanelNote>
      ) : devices.length ? (
        <DataTable columns={columns} rows={devices} rowKey={(d) => d.id} sort={{ by: "Last seen", descending: true }} />
      ) : (
        <PanelNote>No computer is signed in yet.</PanelNote>
      )}
      <Confirm
        isOpen={leaving !== null}
        onOpenChange={(isOpen) => !isOpen && setLeaving(null)}
        title={`Sign Link out on ${leaving?.name ?? "this computer"}?`}
        text="It stops recording for this account until you sign it in again with a new code. Laps you already have stay."
        action="Sign out"
        onConfirm={() => leaving && void signOut(leaving)}
      />
    </Panel>
  );
}
