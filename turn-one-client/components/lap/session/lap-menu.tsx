"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { ShareCardButton } from "@/components/dashboard/simracing/share-card";
import { useShell } from "@/components/shell/shell-context";
import { reprocessSession, setVisibility, SimApiError, type SimLap, type SimSession, type SimSessionSummary } from "@/lib/simracing/api";

const item =
  "flex h-9 cursor-pointer items-center gap-2.5 rounded-[3px] px-2 font-medium outline-none data-[disabled]:cursor-default data-[highlighted]:bg-[#383838] data-[disabled]:text-ink-dim lg:h-[30px]";
const isPublic = (session: SimSession) => session.visibility === 1;

interface LapMenuProps {
  session: SimSession;
  summary: SimSessionSummary | null;
  laps: SimLap[];
  isOwner: boolean;
  /** The same two laps on the page that compares across sessions. */
  analysisHref: string;
  onSession: (session: SimSession) => void;
  onReprocess: () => void;
}

/** What you can do with a session, besides reading it. */
export function LapMenu({ session, summary, laps, isOwner, analysisHref, onSession, onReprocess }: LapMenuProps) {
  const { layers } = useShell();
  const [isSharing, setSharing] = useState(false);

  async function show(to: "me" | "others") {
    const before = session;
    onSession({ ...session, visibility: to === "others" ? 1 : 0 });
    try {
      await setVisibility(session.id, to === "others" ? 1 : 0);
      toast.success(to === "others" ? "Drivers on Pro can open this session now." : "Only you can see this session now.");
    } catch (error) {
      onSession(before);
      toast.error(error instanceof SimApiError && error.isPlanGated ? "Public sessions are part of Pro." : "That didn’t work. Try again.");
    }
  }

  return (
    <>
      <Dropdown.Root>
        <Dropdown.Trigger
          aria-label="More for this session"
          className="grid size-[34px] flex-none place-items-center rounded-[3px] bg-panel-raised transition-colors hover:bg-panel-active data-[state=open]:bg-panel-active lg:size-[30px]"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 fill-current">
            <circle cx="3" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="13" cy="8" r="1.4" />
          </svg>
        </Dropdown.Trigger>
        <Dropdown.Portal container={layers}>
          <Dropdown.Content align="end" sideOffset={5} className="z-50 min-w-[226px] rounded bg-[#232323] p-1.5 text-sm text-ink shadow-[0_14px_44px_#000c]">
            <Dropdown.Item onSelect={() => setSharing(true)} className={item}>
              Save as a picture
            </Dropdown.Item>
            <Dropdown.Item asChild className={item}>
              <Link href={analysisHref}>Compare with other sessions</Link>
            </Dropdown.Item>
            {isOwner ? (
              <>
                <Dropdown.Item onSelect={onReprocess} className={item}>
                  Work the laps out again
                </Dropdown.Item>
                <Dropdown.Separator className="mx-1 my-1.5 border-t border-[#3a3a3a]" />
                <Dropdown.Label className="px-2 pb-1 pt-0.5 text-[13px] text-ink-dim">Who can see it</Dropdown.Label>
                <Dropdown.RadioGroup value={isPublic(session) ? "others" : "me"} onValueChange={(to) => void show(to as "me" | "others")}>
                  {[
                    ["me", "Only me"],
                    ["others", "Drivers on Pro too"],
                  ].map(([value, label]) => (
                    <Dropdown.RadioItem key={value} value={value} className={item}>
                      <span aria-hidden="true" className="grid size-[15px] flex-none place-items-center rounded-full ring-1 ring-inset ring-[#7a7a7a]">
                        <Dropdown.ItemIndicator className="size-[7px] rounded-full bg-ink" />
                      </span>
                      {label}
                    </Dropdown.RadioItem>
                  ))}
                </Dropdown.RadioGroup>
              </>
            ) : null}
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
      {/* Outside the bar, which would keep it under the phone's menu. */}
      {layers && createPortal(<ShareCardButton session={session} summary={summary} laps={laps} open={isSharing} onOpenChange={setSharing} />, layers)}
    </>
  );
}

/** Asks the server to work the laps out again from what Link sent. True when it started. */
export async function startReprocess(sessionId: string): Promise<boolean> {
  try {
    await reprocessSession(sessionId, true);
    toast.success("Working the laps out again. They show up here as they finish.");
    return true;
  } catch (error) {
    toast.error(error instanceof SimApiError && error.status === 429 ? "Once a minute is enough. Try again shortly." : "That didn’t start. Try again.");
    return false;
  }
}
