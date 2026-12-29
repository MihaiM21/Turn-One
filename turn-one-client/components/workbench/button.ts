const base = "press inline-flex h-11 flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-key px-3.5 text-sm font-semibold disabled:opacity-50 lg:h-8";

/** What a key is made of, wherever it is: the bar and the panels use the same. */
export const keyClass = "bg-[image:var(--bar-key)] shadow-[var(--bar-key-shadow)] hover:bg-[image:var(--bar-key-hover)] active:bg-[image:var(--bar-key-pressed)] active:shadow-[var(--bar-key-shadow-pressed)]";

/** What a panel is there for. One in a panel, at most. */
export const mainButtonClass = `${base} bg-[image:var(--key-main)] text-black shadow-[var(--key-main-shadow)] hover:bg-[image:var(--key-main-hover)]`;
export const buttonClass = `${base} ${keyClass} text-ink`;
/** Something that can't be undone. */
export const dangerButtonClass = `${base} bg-crimson text-white shadow-[var(--bar-key-shadow)] hover:bg-crimson-lit`;
export const linkClass = "font-semibold text-ink underline underline-offset-2 hover:text-white";
