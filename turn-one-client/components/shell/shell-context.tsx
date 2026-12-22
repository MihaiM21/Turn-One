"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { LinkStatus } from "@/components/dashboard/shell/link-status-pill";

interface Shell {
  /** Menus and dialogs open in here, so they keep the app's fonts. */
  layers: HTMLElement | null;
  bar: HTMLElement | null;
  link: LinkStatus;
  unread: number;
  isAdmin: boolean;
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
