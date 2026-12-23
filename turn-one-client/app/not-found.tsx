import { DeadEnd } from "@/components/site-v2/dead-end";
import { GoLink } from "@/components/site-v2/ui";

export default function NotFound() {
  return (
    <DeadEnd title="This page isn’t here" text="It may have moved, or the address has a typing mistake in it.">
      <GoLink href="/">Go to the start</GoLink>
      <GoLink tone="quiet" href="/dashboard">
        Open the app
      </GoLink>
    </DeadEnd>
  );
}
