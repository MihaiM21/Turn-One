"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";

import { useShell } from "@/components/shell/shell-context";
import { cn } from "@/lib/utils";

interface PanelsMenuProps<Id extends string> {
  names: Record<Id, string>;
  ids: readonly Id[];
  open: readonly Id[];
  levelName: string;
  isChanged: boolean;
  onToggle: (id: Id) => void;
  onReset: () => void;
  className?: string;
}

const item = "flex h-9 cursor-pointer items-center gap-2.5 rounded-[3px] px-2 font-medium outline-none data-[disabled]:cursor-default data-[highlighted]:bg-[#383838] data-[disabled]:text-ink-dim lg:h-[30px]";

/** Opens and closes any panel of a page, at any level. */
export function PanelsMenu<Id extends string>({ names, ids, open, levelName, isChanged, onToggle, onReset, className }: PanelsMenuProps<Id>) {
  const { layers } = useShell();
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        className={cn("flex h-[34px] flex-none items-center rounded-[3px] bg-panel-raised px-2.5 font-semibold transition-colors hover:bg-panel-active data-[state=open]:bg-panel-active lg:h-[30px]", className)}
      >
        Panels
      </Dropdown.Trigger>
      <Dropdown.Portal container={layers}>
        <Dropdown.Content align="end" sideOffset={5} className="z-50 min-w-[226px] rounded bg-[#232323] p-1.5 text-sm text-ink shadow-[0_14px_44px_#000c]">
          {ids.map((id) => (
            <Dropdown.CheckboxItem
              key={id}
              checked={open.includes(id)}
              disabled={open.length === 1 && open[0] === id}
              // Stays open: you often want to change more than one.
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={() => onToggle(id)}
              className={item}
            >
              <span aria-hidden="true" className={cn("grid size-[15px] flex-none place-items-center rounded-[2px] ring-1 ring-inset ring-[#7a7a7a]", open.includes(id) && "bg-ink text-black ring-ink")}>
                <Dropdown.ItemIndicator>
                  <svg viewBox="0 0 10 10" className="size-2.5 fill-none stroke-current stroke-2">
                    <path d="M1.5 5.5l2.3 2.3 4.7-5.3" />
                  </svg>
                </Dropdown.ItemIndicator>
              </span>
              {names[id]}
            </Dropdown.CheckboxItem>
          ))}
          <Dropdown.Separator className="mx-1 my-1.5 border-t border-[#3a3a3a]" />
          <Dropdown.Item disabled={!isChanged} onSelect={onReset} className={item}>
            Back to the {levelName} layout
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
