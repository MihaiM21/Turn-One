"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { format } from "date-fns";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { barKey } from "@/components/shell/bar";
import { useShell } from "@/components/shell/shell-context";
import { Confirm } from "@/components/workbench/confirm";
import { deleteSession, reprocessSession, setVisibility, SimApiError, type SimLap, type SimSession, type SimSessionSummary } from "@/lib/simracing/api";
import { cn } from "@/lib/utils";

import { SharePicture } from "./share-picture";

const item =
  "flex h-11 cursor-pointer items-center gap-2.5 rounded-key px-2 font-medium outline-none data-[disabled]:cursor-default data-[highlighted]:bg-panel-edge data-[disabled]:text-ink-dim lg:h-8";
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
  onDelete?: () => void;
  /** In a panel's bar instead of the page's. */
  isSmall?: boolean;
}

/** What you can do with a session, besides reading it. */
export function LapMenu({ session, summary, laps, isOwner, analysisHref, onSession, onReprocess, onDelete, isSmall = false }: LapMenuProps) {
  const { layers } = useShell();
  const [isSharing, setSharing] = useState(false);
  const [isAsking, setAsking] = useState(false);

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
          className={cn(
            "grid flex-none place-items-center rounded-key bg-panel-raised transition-colors hover:bg-panel-active data-[state=open]:bg-panel-active",
            isSmall ? "size-7 lg:size-6" : cn("size-11 lg:size-8", barKey),
          )}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 fill-current">
            <circle cx="3" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="13" cy="8" r="1.4" />
          </svg>
        </Dropdown.Trigger>
        <Dropdown.Portal container={layers}>
          <Dropdown.Content align="end" sideOffset={5} className="z-50 min-w-[226px] rounded-card bg-panel-raised p-1.5 ring-1 ring-panel-active text-sm text-ink shadow-[0_14px_44px_#000c]">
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
                <Dropdown.Separator className="mx-1 my-1.5 border-t border-panel-edge" />
                <Dropdown.Label className="px-2 pb-1 pt-0.5 text-fine text-ink-dim">Who can see it</Dropdown.Label>
                <Dropdown.RadioGroup value={isPublic(session) ? "others" : "me"} onValueChange={(to) => void show(to as "me" | "others")}>
                  {[
                    ["me", "Only me"],
                    ["others", "Drivers on Pro too"],
                  ].map(([value, label]) => (
                    <Dropdown.RadioItem key={value} value={value} className={item}>
                      <span aria-hidden="true" className="grid size-[15px] flex-none place-items-center rounded-full ring-1 ring-inset ring-panel-strong">
                        <Dropdown.ItemIndicator className="size-[7px] rounded-full bg-ink" />
                      </span>
                      {label}
                    </Dropdown.RadioItem>
                  ))}
                </Dropdown.RadioGroup>
                {onDelete ? (
                  <>
                    <Dropdown.Separator className="mx-1 my-1.5 border-t border-panel-edge" />
                    <Dropdown.Item onSelect={() => setAsking(true)} className={`${item} text-lost`}>
                      Delete the session
                    </Dropdown.Item>
                  </>
                ) : null}
              </>
            ) : null}
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
      {onDelete ? (
        <Confirm
          isOpen={isAsking}
          onOpenChange={setAsking}
          title={`Delete ${session.track || "this session"}, ${format(new Date(session.startedAt), "d MMM")}?`}
          text="All of its laps go too. This can’t be undone."
          action="Delete"
          onConfirm={onDelete}
        />
      ) : null}
      <SharePicture session={session} summary={summary} laps={laps} isOpen={isSharing} onOpenChange={setSharing} />
    </>
  );
}

/** Deletes a session with its laps. True when it is gone. */
export async function removeSession(sessionId: string): Promise<boolean> {
  try {
    await deleteSession(sessionId);
    toast.success("Session deleted.");
    return true;
  } catch {
    toast.error("The session couldn’t be deleted. Try again.");
    return false;
  }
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
