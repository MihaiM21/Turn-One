"use client";

import { useEffect } from "react";

import { DeadEnd } from "@/components/site-v2/dead-end";
import { GoButton, GoLink } from "@/components/site-v2/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <DeadEnd title="This page didn’t load" text="Something went wrong on our side. Your laps are safe: nothing here changes them.">
      <GoButton onClick={reset}>Try again</GoButton>
      <GoLink tone="quiet" href="/">
        Go to the start
      </GoLink>
    </DeadEnd>
  );
}
