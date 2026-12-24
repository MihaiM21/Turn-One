"use client";

import { GoLink } from "./ui";

/** Goes down the page to the section with this id, gliding when motion is welcome. */
export function ScrollLink({ to, children, className }: { to: string; children: string; className?: string }) {
  return (
    <GoLink
      tone="quiet"
      href={`#${to}`}
      className={className}
      onClick={(e) => {
        const target = document.getElementById(to);
        if (!target || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth" });
      }}
    >
      {children}
    </GoLink>
  );
}
