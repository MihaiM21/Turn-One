"use client";

import * as Dialog from "@radix-ui/react-alert-dialog";

import { useShell } from "@/components/shell/shell-context";

import { buttonClass, dangerButtonClass, mainButtonClass } from "./button";

interface ConfirmProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  text: string;
  /** What the button does, such as "Delete it". */
  action: string;
  /** What the way back says. */
  cancel?: string;
  /** Nothing is lost by it, such as buying: the button isn't red. */
  isSafe?: boolean;
  onConfirm: () => void;
}

/** Asks once more before something that counts. */
export function Confirm({ isOpen, onOpenChange, title, text, action, cancel = "Keep it", isSafe = false, onConfirm }: ConfirmProps) {
  const { layers } = useShell();
  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Portal container={layers}>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content className="fixed left-1/2 top-[28vh] z-50 w-[min(420px,calc(100vw-24px))] -translate-x-1/2 rounded-card bg-panel-raised p-5 text-sm text-ink shadow-[0_24px_80px_#000] outline-none">
          <Dialog.Title className="text-title font-semibold">{title}</Dialog.Title>
          <Dialog.Description className="mt-1.5 text-pretty text-body leading-snug text-ink-mid">{text}</Dialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Cancel className={buttonClass}>{cancel}</Dialog.Cancel>
            <Dialog.Action onClick={onConfirm} className={isSafe ? mainButtonClass : dangerButtonClass}>
              {action}
            </Dialog.Action>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
