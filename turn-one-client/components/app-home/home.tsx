"use client";

import { F1Desk } from "@/components/f1-home/f1-desk";
import { useShell } from "@/components/shell/shell-context";
import { useFocus } from "@/hooks/use-focus";

import { HomeDesk } from "./home-desk";

/** What they said they come for. Who comes for both gets the races until there is a lap to show. */
export function Home() {
  const { focus } = useFocus();
  const { all } = useShell().sessions;
  return focus === "f1" || (focus === "both" && all?.length === 0) ? <F1Desk isHome /> : <HomeDesk />;
}
