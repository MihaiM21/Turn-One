"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { getLapTelemetry } from "@/lib/simracing/api";

import { lapHref } from "./hrefs";

/** Opens a lap of yours from somewhere that only knows which one it is: its page needs its session too. */
export function useOpenLap(): { open: (lapId: string) => Promise<void>; isOpening: boolean } {
  const router = useRouter();
  const [isOpening, setOpening] = useState(false);
  return {
    isOpening,
    open: async (lapId) => {
      setOpening(true);
      try {
        const { sessionId, lapNumber } = await getLapTelemetry(lapId, { step: 10, channels: ["speed"] });
        router.push(lapHref(sessionId, { lap: lapNumber, ref: null }));
      } catch {
        setOpening(false);
        toast.error("Your lap didn’t open. Try again.");
      }
    },
  };
}
