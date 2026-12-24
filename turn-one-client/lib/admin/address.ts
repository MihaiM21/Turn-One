"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** The address's query with a few things changed. Null or nothing takes one out. */
export function withQuery(search: string, changes: Record<string, string | null>): string {
  const query = new URLSearchParams(search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) query.set(key, value);
    else query.delete(key);
  }
  return query.toString();
}

/** What a page shows lives in its address, so a link brings it back. */
export function useAddress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const write = (changes: Record<string, string | null>) => {
    // Read from the address itself: a search is written a moment after it was typed.
    const query = withQuery(window.location.search, changes);
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  };
  return [search, write] as const;
}
