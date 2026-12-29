"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { SimApiError } from "@/lib/simracing/api";
import { getOverlayLinks, makeOverlayLink, removeOverlayLink, type OverlayLink } from "@/lib/simracing/overlay-links";

export interface OverlayLinks {
  /** Null while they load, undefined when they can't be read. */
  all: OverlayLink[] | null | undefined;
  /** The one whose addresses are copied. */
  picked: OverlayLink | null;
  pick: (id: string) => void;
  isMaking: boolean;
  /** True when there is a new one. */
  make: (label: string) => Promise<boolean>;
  remove: (link: OverlayLink) => Promise<void>;
}

export function useOverlayLinks(): OverlayLinks {
  const [all, setAll] = useState<OverlayLink[] | null | undefined>(null);
  const [pickedId, pick] = useState<string | null>(null);
  const [isMaking, setMaking] = useState(false);

  useEffect(() => {
    let isGone = false;
    getOverlayLinks().then(
      (links) => !isGone && setAll(links),
      () => !isGone && setAll(undefined),
    );
    return () => {
      isGone = true;
    };
  }, []);

  return {
    all,
    picked: all?.find((l) => l.id === pickedId) ?? all?.[0] ?? null,
    pick,
    isMaking,
    make: async (label) => {
      setMaking(true);
      try {
        const link = await makeOverlayLink(label.trim() || "My stream");
        setAll((old) => [link, ...(old ?? [])]);
        pick(link.id);
        return true;
      } catch (error) {
        toast.error(error instanceof SimApiError && error.isPlanGated ? "Overlays are part of Pro." : "The link wasn’t made. Try again.");
        return false;
      } finally {
        setMaking(false);
      }
    },
    remove: async (link) => {
      try {
        await removeOverlayLink(link.id);
        setAll((old) => old?.filter((l) => l.id !== link.id));
        toast.success(`“${link.label}” is switched off. OBS can’t use it any more.`);
      } catch {
        toast.error("The link is still on. Try again.");
      }
    },
  };
}
