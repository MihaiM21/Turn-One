"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { LinkStatus } from "@/components/dashboard/shell/link-status-pill";
import type { SimSession } from "@/lib/simracing/api";

/** Every session of yours, the newest first. */
export interface Sessions {
  /** Null while they load, and undefined when they can't be read. */
  all: SimSession[] | null | undefined;
  /** Takes some away without asking the server again. */
  forget: (ids: readonly string[]) => void;
  /** Asks again, such as when a new one has just begun. */
  reload: () => void;
}

interface Shell {
  /** Menus and dialogs open in here, so they keep the app's fonts. */
  layers: HTMLElement | null;
  bar: HTMLElement | null;
  link: LinkStatus;
  unread: number;
  isAdmin: boolean;
  sessions: Sessions;
  openSearch: () => void;
}

export const ShellContext = createContext<Shell | null>(null);

export function useShell(): Shell {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("this needs the app frame around it");
  return shell;
}

/** A page's own controls in the bar at the top, in place of its name. */
export function InBar({ children }: { children: ReactNode }) {
  const { bar } = useShell();
  return bar && createPortal(children, bar);
}
