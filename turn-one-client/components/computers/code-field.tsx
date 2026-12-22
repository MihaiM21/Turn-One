"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

const LENGTH = 8;

/** Letters and digits of what was typed or pasted, as Link writes them. */
export const readCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, LENGTH);

/** One text field drawn as eight boxes, so a code can be typed, pasted and read out as one word. */
export function CodeField({ code, onChange, isBusy }: { code: string; onChange: (code: string) => void; isBusy: boolean }) {
  const [isFocused, setFocused] = useState(false);
  return (
    <div className="relative inline-flex gap-[5px] font-figures text-[26px] font-semibold">
      {Array.from({ length: LENGTH }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={cn(
            "grid h-11 w-[34px] place-items-center bg-panel-raised max-[360px]:w-[30px]",
            i === LENGTH / 2 && "ml-2.5",
            isFocused && i === Math.min(code.length, LENGTH - 1) && "outline-2 outline-ink",
          )}
        >
          {code[i]}
        </span>
      ))}
      <input
        aria-label="Code from Turn One Link"
        value={code}
        readOnly={isBusy}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(readCode(e.target.value))}
        className="absolute inset-0 w-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}
