"use client";

import { useAuth } from "@/components/auth/auth-provider";
import { focusOf, saveFocus, type FocusId } from "@/lib/focus";

/** What the driver sees first, and how to change it. */
export function useFocus() {
  const { user, refresh } = useAuth();
  return {
    focus: focusOf(user),
    async choose(focus: FocusId) {
      await saveFocus(focus);
      await refresh();
    },
  };
}
