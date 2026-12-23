import { DeadEnd } from "@/components/site-v2/dead-end";
import { GoLink } from "@/components/site-v2/ui";

/** For a session that hasn't been published, or never was. It gives the visitor, and the crawler, somewhere real to go. */
export default function F1NotFound() {
  return (
    <DeadEnd title="That session isn’t here" text="The archive holds past sessions with complete data. New ones are paused: since October 2026 the timing feed needs a paid login.">
      <GoLink href="/f1">See every session</GoLink>
    </DeadEnd>
  );
}
