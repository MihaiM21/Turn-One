const base = "inline-flex h-10 flex-none items-center justify-center gap-1.5 rounded-[3px] px-3 text-sm font-semibold transition-colors disabled:opacity-60 lg:h-[30px]";

/** What a panel is there for. One in a panel, at most. */
export const mainButtonClass = `${base} bg-ink text-black hover:bg-white`;
export const buttonClass = `${base} bg-panel-raised text-ink hover:bg-panel-active`;
export const linkClass = "font-semibold text-ink underline underline-offset-2 hover:text-white";
