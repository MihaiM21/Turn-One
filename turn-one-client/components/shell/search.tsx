"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Command } from "cmdk";
import { format } from "date-fns";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/auth/auth-provider";
import { ACCOUNT_MENU, ADMIN_SECTION, ELSEWHERE, hrefFor, LINK_SECTION, MENU } from "@/lib/navigation/app-nav";
import { searchScore } from "@/lib/search-score";
import { formatLapTime, type SimSession } from "@/lib/simracing/api";

import { usePageCommands, type Command as PageCommand } from "./commands";
import { useShell } from "./shell-context";

interface SearchProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  sessions: SimSession[] | null | undefined;
}

/** Ctrl K: go to a page or a session, or do something on the page you are on. */
export function Search({ isOpen, onOpenChange, sessions }: SearchProps) {
  const { layers, isAdmin } = useShell();
  const { user } = useAuth();
  const router = useRouter();
  const onThisPage = usePageCommands();

  const pages: PageCommand[] = [...MENU, ...ACCOUNT_MENU, LINK_SECTION, ...(isAdmin ? [ADMIN_SECTION] : [])].flatMap((section) =>
    section.pages.flatMap((page) => {
      const href = hrefFor(page, user?.username);
      if (!href) return [];
      return { title: page.title, hint: page.title === section.title ? undefined : section.title, words: page.words, run: () => router.push(href) };
    }),
  );
  const groups = [
    ...onThisPage,
    { title: "Pages", commands: [...pages, ...ELSEWHERE.map((page) => ({ ...page, hint: undefined, run: () => router.push(page.href) }))] },
    {
      title: "Recent sessions",
      commands: (sessions ?? []).map((s) => ({
        title: `${s.track || "Unknown track"}, ${format(new Date(s.startedAt), "d MMM")}`,
        hint: s.bestLapMs ? formatLapTime(s.bestLapMs) : undefined,
        words: s.carModel,
        run: () => router.push(`/simracing/sessions/${s.id}`),
      })),
    },
  ].filter((group) => group.commands.length);

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal container={layers}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[11vh] z-50 w-[min(540px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-[5px] bg-[#1e1e1e] text-sm text-ink shadow-[0_24px_80px_#000] outline-none"
        >
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Command loop label="Search" filter={(_, query, [title, ...others] = []) => searchScore(query, title, others.join(" "))}>
            <Command.Input
              placeholder={onThisPage.length ? "Go to a page, a corner or a panel" : "Go to a page or a session"}
              className="h-[50px] w-full border-b border-[#333] bg-transparent px-4 text-[17px] outline-none placeholder:text-ink-dim"
            />
            <Command.List className="max-h-[46vh] overflow-auto p-1.5 [scrollbar-color:#4a4a4a_transparent] [scrollbar-width:thin]">
              <Command.Empty className="px-2.5 py-2 text-ink-dim">Nothing by that name</Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group.title}
                  heading={group.title}
                  className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:text-[13px] [&_[cmdk-group-heading]]:text-ink-dim"
                >
                  {group.commands.map((command, i) => (
                    <Command.Item
                      // Two sessions can share a track and a day.
                      key={`${command.title}-${i}`}
                      value={`${group.title} ${command.title} ${i}`}
                      keywords={[command.title, command.hint ?? "", command.words ?? ""]}
                      onSelect={() => {
                        onOpenChange(false);
                        command.run();
                      }}
                      className="flex h-[34px] cursor-pointer items-center justify-between gap-4 rounded-[3px] px-2.5 font-medium data-[selected=true]:bg-[#383838]"
                    >
                      <span className="truncate">{command.title}</span>
                      {command.hint ? <span className="flex-none text-ink-dim">{command.hint}</span> : null}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
