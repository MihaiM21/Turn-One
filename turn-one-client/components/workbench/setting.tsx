import type { ReactNode } from "react";

/** One thing to set: what it is and what it does, with the control beside it. */
export function Setting({ name, text, children }: { name: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-panel-line px-3 py-2.5 first:border-t-0 first:pt-1">
      <div className="min-w-0 flex-1 basis-[190px]">
        <p className="font-semibold text-ink">{name}</p>
        {text ? <p className="mt-0.5 max-w-[56ch] text-pretty leading-snug text-ink-mid">{text}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** On or off. */
export function Switch({ label, isOn, onChange }: { label: string; isOn: boolean; onChange: (isOn: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      onClick={() => onChange(!isOn)}
      className="group/switch grid h-10 flex-none place-items-center lg:h-[30px]"
    >
      <span className="block h-5 w-9 rounded-full bg-[#3a3a3a] p-0.5 transition-colors group-aria-checked/switch:bg-ink">
        <span className="block size-4 rounded-full bg-ink-mid transition-[translate,background-color] group-aria-checked/switch:translate-x-4 group-aria-checked/switch:bg-black" />
      </span>
    </button>
  );
}
