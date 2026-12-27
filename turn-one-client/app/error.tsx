"use client";

import { useEffect } from "react";

import { DeadEnd } from "@/components/site-v2/dead-end";
import { GoButton, GoLink } from "@/components/site-v2/ui";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <DeadEnd title="This page didn’t load" text="Something went wrong on our side. Your laps are safe: nothing here changes them.">
      <GoButton onClick={retry}>Try again</GoButton>
      <GoLink tone="quiet" href="/">
        Go to the start
      </GoLink>
    </DeadEnd>
  );
}
