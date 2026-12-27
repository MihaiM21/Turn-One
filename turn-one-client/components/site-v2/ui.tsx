import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** The small parts every v2 public page is built from. */

type GoTone = "main" | "quiet";

const go = (tone: GoTone, compact: boolean, className?: string) =>
  cn(
    "font-display group inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-md leading-none tracking-[0.035em] text-white press",
    compact ? "h-11 px-4 text-title lg:h-10" : "h-[52px] px-6 text-xl",
    tone === "main" ? "bg-crimson hover:bg-crimson-lit" : "bg-bone/10 shadow-[inset_0_0_0_1px_rgb(237_232_222/0.22)] hover:bg-bone/20",
    className,
  );

const Arrow = () => (
  <svg
    viewBox="0 0 16 16"
    aria-hidden="true"
    className="size-4 fill-none stroke-current stroke-[2.2] transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
  >
    <path d="M1 8h13M9 3l5 5-5 5" />
  </svg>
);

interface GoProps {
  tone?: GoTone;
  compact?: boolean;
}

/** The action on a page. One `main` per screen; everything else is `quiet`. */
export function GoLink({ tone = "main", compact = false, className, children, ...rest }: GoProps & ComponentProps<typeof Link>) {
  return (
    <Link className={go(tone, compact, className)} {...rest}>
      {children}
      {tone === "main" ? <Arrow /> : null}
    </Link>
  );
}

export function GoButton({ tone = "main", compact = false, className, children, ...rest }: GoProps & ComponentProps<"button">) {
  return (
    <button type="button" className={go(tone, compact, className)} {...rest}>
      {children}
      {tone === "main" ? <Arrow /> : null}
    </button>
  );
}

const DISPLAY = {
  /** The first words of a page. */
  hero: "text-[clamp(3.25rem,15.5vw,5.6rem)] stage:text-[clamp(3.6rem,8.3vw,8.25rem)]",
  /** Over a 3D scene. */
  scene: "text-[clamp(2.6rem,12.4vw,4.5rem)] stage:text-[clamp(2.9rem,5.9vw,5.9rem)]",
  /** On a plain part of the page. */
  section: "text-[clamp(2.6rem,4.8vw,4.9rem)]",
};

/** Headings, in the instrument's cream. */
export function Display({
  as: Heading = "h2",
  size = "scene",
  className,
  ...rest
}: { as?: "h1" | "h2" | "h3"; size?: keyof typeof DISPLAY } & ComponentProps<"h2">) {
  // The line height comes after the size: a size sets one too, and the last one wins.
  return <Heading className={cn("font-display text-balance tracking-[-0.008em] text-bone", DISPLAY[size], "leading-[0.88]", className)} {...rest} />;
}

/** The sentence or two under a heading. */
export function Lead({ className, ...rest }: ComponentProps<"p">) {
  return <p className={cn("over-drawing max-w-[44ch] text-pretty text-[clamp(1.03rem,1.4vw,1.25rem)] leading-normal text-bone-mid", className)} {...rest} />;
}

/** Notes: where something comes from, what is a sample. */
export const SMALL = "text-body leading-snug text-bone-dim";

/** The boxed label the instrument puts on a part. */
export function Tag({ lit = false, className, children }: { lit?: boolean; className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "font-display inline-block whitespace-nowrap border px-2.5 pb-1.5 pt-1 text-base leading-none tracking-[0.07em]",
        lit ? "border-bone bg-bone text-background" : "border-bone/65 bg-background/90 text-bone",
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface Row {
  name: ReactNode;
  text: ReactNode;
  /** Short note on the right: a plan, a platform, a state. */
  note?: ReactNode;
}

/** A ruled list: what it is, what it does, and a note. */
export function Rows({ rows, className }: { rows: Row[]; className?: string }) {
  return (
    <ul className={cn("border-t border-bone/15", className)}>
      {rows.map((row, i) => (
        <li
          key={i}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-2 border-b border-bone/15 py-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)_8rem] md:gap-x-9"
        >
          <span className="font-display text-[clamp(1.5rem,2.1vw,2rem)] leading-none tracking-normal text-bone">{row.name}</span>
          <span className="col-span-full row-start-2 text-pretty text-bone-mid md:col-auto md:row-auto">{row.text}</span>
          <span className="text-right text-base text-bone-dim">{row.note}</span>
        </li>
      ))}
    </ul>
  );
}

/** What the instrument reads from a part: a channel and its unit. */
export function Channels({ channels, className }: { channels: { name: string; unit: string }[]; className?: string }) {
  return (
    <dl className={cn("max-w-[470px] border-t border-bone/20", className)}>
      {channels.map((c) => (
        <div key={c.name} className="flex items-baseline justify-between gap-5 border-b border-bone/20 py-2.5">
          <dt className="font-display text-2xl leading-none tracking-normal text-bone">{c.name}</dt>
          <dd className="text-right text-base text-bone-dim">{c.unit}</dd>
        </div>
      ))}
    </dl>
  );
}
