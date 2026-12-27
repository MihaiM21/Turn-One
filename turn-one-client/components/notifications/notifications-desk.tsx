"use client";

import { formatDistanceToNow } from "date-fns";
import { useState } from "react";

import { Said, type Answer } from "@/components/account/said";
import { buttonClass } from "@/components/workbench/button";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { groupThousands } from "@/lib/lap/format";
import { getNotifications, getNotificationStats, markAllRead, markRead, typeWord } from "@/lib/inbox";
import { cn } from "@/lib/utils";
import { NOTIFICATIONS_LAYOUTS, NOTIFICATIONS_PANELS, type NotificationsPanelId } from "@/lib/workbench/levels";

const IDS = Object.keys(NOTIFICATIONS_PANELS) as NotificationsPanelId[];

export function NotificationsDesk() {
  const list = useAnswer("list", getNotifications);
  const stats = useAnswer("stats", getNotificationStats);
  const [isBusy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);

  async function mark(ask: () => Promise<void>, problem: string) {
    setBusy(true);
    setAnswer(null);
    try {
      await ask();
      list.reload();
      stats.reload();
    } catch {
      setAnswer({ isProblem: true, text: problem });
    }
    setBusy(false);
  }

  const unread = stats.data?.unreadCount ?? 0;
  const panel = () => ({
    node: (
      <Panel
        title={NOTIFICATIONS_PANELS.list}
        className="flex-1"
        tools={
          unread > 0 ? (
            <button type="button" disabled={isBusy} onClick={() => void mark(markAllRead, "They weren’t marked as read. Try again.")} className={toolClass}>
              Mark all as read
            </button>
          ) : null
        }
      >
        <Said answer={answer} className="px-edge pb-2.5" />
        {!list.data ? (
          <PanelNote>{list.error ? "Your notifications didn’t load. Open the page again in a minute." : "Loading your notifications…"}</PanelNote>
        ) : list.data.length === 0 ? (
          <PanelNote>You have no notifications yet.</PanelNote>
        ) : (
          <>
            {stats.data ? (
              <p className="px-edge pb-2.5 text-ink-dim">
                {groupThousands(stats.data.unreadCount)} unread, {groupThousands(stats.data.totalNotifications)} in all.
              </p>
            ) : null}
            <ul>
              {list.data.map((n) => (
                <li key={n.id} className={cn("flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-panel-line px-edge py-2.5", !n.isRead && "bg-[#1c1c1c]")}>
                  <span aria-hidden="true" className={cn("mt-[7px] size-[7px] flex-none rounded-full", n.isRead ? "bg-transparent" : "bg-ink")} />
                  <div className="min-w-0 flex-1 basis-[220px]">
                    <h4 className={cn("break-words", n.isRead ? "font-medium text-ink-mid" : "font-semibold text-ink")}>
                      {n.isRead ? null : <span className="sr-only">Unread: </span>}
                      {n.title}
                    </h4>
                    <p className="max-w-[70ch] whitespace-pre-line break-words text-ink-mid">{n.message}</p>
                    <p className="mt-0.5 text-ink-dim">
                      {typeWord(n.type)} · {formatDistanceToNow(new Date(n.receivedAt), { addSuffix: true })}
                    </p>
                  </div>
                  {n.isRead ? null : (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-label={`Mark “${n.title}” as read`}
                      onClick={() => void mark(() => markRead(n.notificationId), "It wasn’t marked as read. Try again.")}
                      className={buttonClass}
                    >
                      Mark as read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    ),
  });
  return <Desk page="notifications" ids={IDS} names={NOTIFICATIONS_PANELS} layouts={NOTIFICATIONS_LAYOUTS} panel={panel} />;
}
