"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import { formatLastSeen } from "@/components/dashboard/shell/link-status-pill";
import { findPage, hrefFor, type AppSection } from "@/lib/navigation/app-nav";
import { cn } from "@/lib/utils";

import { Icon } from "./icons";
import { useShell } from "./shell-context";

export const rowClass =
  "flex w-full items-center gap-2.5 rounded-[3px] px-2 text-left font-medium text-ink-mid transition-colors hover:bg-panel-raised hover:text-ink aria-[current=page]:bg-panel-active aria-[current=page]:font-semibold aria-[current=page]:text-ink";

/** A list of sections, as in the menu on the left and behind "More" on a phone. */
export function MenuLinks({ sections, rowHeight, onNavigate }: { sections: AppSection[]; rowHeight: string; onNavigate?: () => void }) {
  const current = findPage(usePathname())?.section.id;
  const { user } = useAuth();
  return (
    <ul>
      {sections.map((section) => {
        const href = hrefFor(section.pages[0], user?.username);
        return href ? (
          <li key={section.id}>
            <Link href={href} aria-current={section.id === current ? "page" : undefined} onClick={onNavigate} className={cn(rowClass, rowHeight)}>
              <Icon name={section.id} />
              {section.title}
            </Link>
          </li>
        ) : null;
      })}
    </ul>
  );
}

/** Whether Turn One Link is connected, always in view, and the way to its page. */
export function LinkCard({ onNavigate }: { onNavigate?: () => void }) {
  const { link } = useShell();
  const isCurrent = findPage(usePathname())?.section.id === "link";
  const { title, text } =
    link.kind === "online"
      ? { title: "Link connected", text: link.device.name }
      : link.kind === "none"
        ? { title: "Connect your PC", text: "To record your laps" }
        : link.kind === "loading"
          ? { title: "Turn One Link", text: "Checking…" }
          : { title: "Link not running", text: link.device ? `Last seen ${formatLastSeen(link.device.lastSeenAt)}` : "Not seen yet" };
  return (
    <Link
      href={link.kind === "none" ? "/simracing/download" : "/link"}
      aria-current={isCurrent ? "page" : undefined}
      onClick={onNavigate}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 rounded-[3px] bg-panel-raised px-2 py-2 leading-tight transition-colors hover:bg-panel-active aria-[current=page]:bg-panel-active"
    >
      <span
        aria-hidden="true"
        className={cn("mt-1.5 size-[7px] rounded-full", link.kind === "online" ? "bg-gained" : link.kind === "none" ? "bg-crimson" : "bg-ink-dim")}
      />
      <span className="truncate font-semibold text-ink">{title}</span>
      <span className="col-start-2 truncate text-[13px] text-ink-dim">{text}</span>
    </Link>
  );
}
