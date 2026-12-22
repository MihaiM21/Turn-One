"use client";

import { format } from "date-fns";
import Link from "next/link";
import { useState } from "react";

import { buttonClass, linkClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Setting } from "@/components/workbench/setting";
import type { OverlayLink } from "@/lib/simracing/overlay-links";
import { OVERLAYS_PANELS } from "@/lib/workbench/levels";

import type { OverlayLinks } from "./use-overlay-links";

/** Who may see your car live: one link for every place it is used. */
export function LinksPanel({ links, isIncluded }: { links: OverlayLinks; /** The driver's plan has overlays. */ isIncluded: boolean }) {
  const { all, picked, pick, isMaking, make, remove } = links;
  const [label, setLabel] = useState("");
  const [leaving, setLeaving] = useState<OverlayLink | null>(null);
  return (
    <Panel title={OVERLAYS_PANELS.links} className="flex-1">
      <PanelNote>Whoever has a link can watch your car live, and nothing else. If one got out, switch it off.</PanelNote>
      {isIncluded ? (
        <form
          className="flex flex-wrap gap-1.5 px-3 pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            void make(label).then((isMade) => isMade && setLabel(""));
          }}
        >
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={60}
            placeholder="Name, such as Friday stream"
            aria-label="Name of the new link"
            className="h-10 min-w-0 flex-1 basis-[180px] rounded-[3px] bg-panel-raised px-2.5 text-ink placeholder:text-ink-dim lg:h-[30px]"
          />
          <button type="submit" disabled={isMaking} className={all?.length ? buttonClass : mainButtonClass}>
            {isMaking ? "Making it…" : "Make a link"}
          </button>
        </form>
      ) : (
        <PanelNote>
          Overlays are part of Pro.{" "}
          <Link href="/pricing" className={linkClass}>
            See the plans
          </Link>
        </PanelNote>
      )}
      {all === null ? (
        <PanelNote>Loading your links…</PanelNote>
      ) : all === undefined ? (
        <PanelNote>Your links didn’t load. Open the page again in a minute.</PanelNote>
      ) : (
        all.map((link) => (
          <Setting
            key={link.id}
            name={
              all.length > 1 ? (
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input type="radio" name="overlay-link" checked={link === picked} onChange={() => pick(link.id)} className="size-4 flex-none accent-ink" />
                  {link.label}
                </label>
              ) : (
                link.label
              )
            }
            text={`Made on ${format(new Date(link.createdAt), "d MMM yyyy")}${link.expiresAt ? `, works until ${format(new Date(link.expiresAt), "d MMM, HH:mm")}` : ""}`}
          >
            <button type="button" aria-label={`Switch off ${link.label}`} onClick={() => setLeaving(link)} className={buttonClass}>
              Switch off
            </button>
          </Setting>
        ))
      )}
      <Confirm
        isOpen={leaving !== null}
        onOpenChange={(isOpen) => !isOpen && setLeaving(null)}
        title={`Switch off “${leaving?.label}”?`}
        text="Every overlay that uses it stops within half an hour, and it can’t be switched on again."
        action="Switch it off"
        onConfirm={() => leaving && void remove(leaving)}
      />
    </Panel>
  );
}
