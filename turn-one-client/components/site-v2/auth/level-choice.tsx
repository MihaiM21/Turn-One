"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { safeNextPath } from "@/lib/auth-utils";
import type { LevelId } from "@/lib/workbench/levels";
import { chooseLevel, DEFAULT_LEVEL } from "@/lib/level";
import { LEVEL } from "@/lib/site/auth";

interface LevelCard {
  id: LevelId;
  name: string;
  description: string;
  /** Drawn on the server: the browser doesn't need the lap for it. */
  sketch: ReactNode;
}

/** Four starts, side by side. Picking one is all there is to do. */
export function LevelChoice({ levels, next }: { levels: LevelCard[]; next: string }) {
  const router = useRouter();
  const pick = (level: LevelId) => {
    chooseLevel(level);
    router.replace(safeNextPath(next));
  };
  return (
    <>
      <ul className="mt-7 grid grid-cols-2 gap-2.5 stage:mt-9 stage:grid-cols-4 stage:gap-4">
        {levels.map(({ id, name, description, sketch }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => pick(id)}
              className="flex h-full w-full flex-col rounded-lg bg-[#0b0b0b]/90 p-2 text-left ring-1 ring-[#2c2c2c] transition-shadow hover:ring-2 hover:ring-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bone stage:p-2.5"
            >
              {sketch}
              <span className="font-display mb-1 mt-3 block text-2xl leading-none tracking-normal text-bone stage:text-[1.75rem]">{name}</span>
              <span className="block text-balance text-[15px] leading-snug text-[#c6c6c6]">{description}</span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => pick(DEFAULT_LEVEL)}
        className="mt-4 min-h-11 text-base font-semibold text-[#a59f94] underline underline-offset-4 hover:text-white"
      >
        {LEVEL.later}
      </button>
    </>
  );
}
