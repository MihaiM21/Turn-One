"use client";

import Image from "next/image";
import { useRef, useState } from "react";

import { mainButtonClass } from "@/components/workbench/button";
import { Panel, PanelNote } from "@/components/workbench/panel";
import type { useAnswer } from "@/hooks/use-answer";
import { count, problemText } from "@/lib/admin/laps";
import { findPictures, pictureTotals, pictureUrl, refusal, uploadPicture, type Picture } from "@/lib/admin/media";
import { fileSize } from "@/lib/admin/words";
import { cn } from "@/lib/utils";
import { ADMIN_MEDIA_PANELS } from "@/lib/workbench/levels";

import { LoadProblem, OutcomeLine, Search, type Outcome } from "../panel/parts";

interface PicturesPanelProps {
  pictures: ReturnType<typeof useAnswer<Picture[]>>;
  search: string;
  onSearch: (search: string) => void;
  picked: string | null;
  onPick: (id: string) => void;
}

export function PicturesPanel({ pictures, search, onSearch, picked, onPick }: PicturesPanelProps) {
  const input = useRef<HTMLInputElement>(null);
  const [isSending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const all = pictures.data;
  const found = all ? findPictures(all, search) : [];
  const totals = all && pictureTotals(all);

  async function upload(file: File) {
    const problem = refusal(file);
    if (problem) return setOutcome({ text: problem, isProblem: true });
    setSending(true);
    setOutcome(null);
    try {
      await uploadPicture(file);
      setOutcome({ text: `${file.name} is uploaded.` });
      pictures.reload();
    } catch (error) {
      setOutcome({ text: problemText(error, "The picture didn’t upload. Try again."), isProblem: true });
    } finally {
      setSending(false);
    }
  }

  return (
    <Panel title={ADMIN_MEDIA_PANELS.pictures} className="flex-1" tools={<Search label="Find by name or alt text" placeholder="Name or alt text" value={search} onSearch={onSearch} />}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-edge pb-3">
        <p className="min-w-0 text-[1.07em] leading-snug text-ink">
          {totals
            ? all.length
              ? `${count(all.length, "picture")}, ${fileSize(totals.bytes)}. ${totals.withAlt} with alt text, ${totals.lately} added this week.`
              : "No pictures yet."
            : null}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
        <button type="button" disabled={isSending} onClick={() => input.current?.click()} className={mainButtonClass}>
          {isSending ? "Uploading…" : "Upload a picture"}
        </button>
      </div>
      <OutcomeLine outcome={outcome} />
      <LoadProblem error={pictures.error} otherwise="The pictures didn’t load." onRetry={pictures.reload} />
      {!all ? (
        pictures.error ? null : <PanelNote>Loading pictures…</PanelNote>
      ) : all.length && !found.length ? (
        <PanelNote>No picture matches this.</PanelNote>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3 px-edge pb-3">
          {found.map((picture) => (
            <li key={picture.id} className="min-w-0">
              <button type="button" aria-pressed={picture.id === picked} onClick={() => onPick(picture.id)} className="group/picture block w-full text-left">
                <span className={cn("relative block aspect-square bg-panel-raised", picture.id === picked && "outline-2 outline-offset-2 outline-ink")}>
                  <Image src={pictureUrl(picture)} alt={picture.altText || picture.originalFileName} fill unoptimized sizes="200px" className="object-cover" />
                </span>
                <span className={cn("mt-1.5 block truncate leading-snug group-hover/picture:text-ink", picture.id === picked ? "text-ink" : "text-ink-mid")}>{picture.originalFileName}</span>
                {picture.altText?.trim() ? null : <span className="block leading-snug text-ink-dim">No alt text</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
