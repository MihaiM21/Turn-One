"use client";

import Link from "next/link";
import { useState } from "react";

import type { SceneName } from "@/lib/rig/timeline";
import { cn } from "@/lib/utils";

export interface SceneListItem {
  name: string;
  text: string;
  href: string;
  /** What the section shows while this one is picked. */
  scene: SceneName;
}

/** Links that change the drawing of the `Scene` they are in. Its `show` is the first item's scene. */
export function SceneList({ items }: { items: SceneListItem[] }) {
  const [current, setCurrent] = useState(0);
  const pick = (i: number, element: HTMLElement) => {
    setCurrent(i);
    // The director watches this attribute and moves to the new scene.
    element.closest<HTMLElement>("[data-scene]")?.setAttribute("data-scene", items[i].scene);
  };
  return (
    <ul className="mt-7 border-t border-bone/20">
      {items.map((item, i) => (
        <li key={item.name} className="border-b border-bone/20">
          <Link
            href={item.href}
            onPointerEnter={(e) => pick(i, e.currentTarget)}
            onFocus={(e) => pick(i, e.currentTarget)}
            className={cn(
              "block py-4 transition-[opacity,padding] duration-300 hover:pl-3.5 hover:opacity-100 focus-visible:pl-3.5 motion-reduce:transition-none",
              i === current ? "pl-3.5" : "opacity-60",
            )}
          >
            <span className="font-display block text-[clamp(2rem,3.2vw,3.1rem)] leading-[0.95] tracking-normal text-bone">{item.name}</span>
            <span className="mt-1 block max-w-[44ch] text-[17px] text-[#cbc4b8]">{item.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
