"use client";

import Image from "next/image";
import { useState } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { TextField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { problemText } from "@/lib/admin/laps";
import { changePicture, deletePicture, pictureUrl, type Picture } from "@/lib/admin/media";
import { day, fileSize } from "@/lib/admin/words";
import { ADMIN_MEDIA_PANELS } from "@/lib/workbench/levels";

import { DeleteLink, Facts, OutcomeLine, useShowOnPhone, type Outcome } from "../panel/parts";

interface PicturePanelProps {
  id: string | null;
  picture: Picture | undefined;
  isListed: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}

export function PicturePanel({ id, picture, isListed, onChanged, onDeleted }: PicturePanelProps) {
  const top = useShowOnPhone(id, isListed);
  return (
    <Panel title={ADMIN_MEDIA_PANELS.picture} className="flex-1">
      <div ref={top} className="scroll-mt-24">
        {!id ? (
          <PanelNote>Pick a picture to copy its address or change it.</PanelNote>
        ) : !picture ? (
          <PanelNote>{isListed ? "There is no picture here. It may have been deleted." : "Loading the picture…"}</PanelNote>
        ) : (
          <Details picture={picture} onChanged={onChanged} onDeleted={onDeleted} />
        )}
      </div>
    </Panel>
  );
}

function Details({ picture, onChanged, onDeleted }: { picture: Picture; onChanged: () => void; onDeleted: () => void }) {
  const [name, setName] = useState(picture.originalFileName);
  const [alt, setAlt] = useState(picture.altText ?? "");
  const [isWorking, setWorking] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const url = pictureUrl(picture);
  const isChanged = name !== picture.originalFileName || alt !== (picture.altText ?? "");

  async function run(action: () => Promise<unknown>, done: () => void, otherwise: string) {
    setWorking(true);
    setOutcome(null);
    try {
      await action();
      done();
    } catch (error) {
      setOutcome({ text: problemText(error, otherwise), isProblem: true });
    } finally {
      setWorking(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setOutcome({ text: "Address copied." });
    } catch {
      setOutcome({ text: "Your browser didn’t let us copy. Open the picture and copy its address there.", isProblem: true });
    }
  }

  return (
    <div className="px-edge pb-3">
      <div className="relative h-[240px] bg-panel-raised">
        <Image src={url} alt={picture.altText || picture.originalFileName} fill unoptimized sizes="420px" className="object-contain" />
      </div>
      <Facts
        className="mt-2"
        facts={[
          ["Size", fileSize(picture.size)],
          ["Uploaded", day(picture.uploadedAt)],
        ]}
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => void copy()} className={buttonClass}>
          Copy its address
        </button>
        <a href={url} target="_blank" rel="noreferrer" className={buttonClass}>
          Open it
        </a>
      </div>
      <form
        className="mt-3 space-y-2.5 border-t border-panel-line pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isChanged) return;
          void run(
            () => changePicture(picture.id, alt, name),
            () => {
              setOutcome({ text: "Saved." });
              onChanged();
            },
            "It didn’t save. Try again.",
          );
        }}
      >
        <TextField label="File name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Alt text" value={alt} onChange={(e) => setAlt(e.target.value)} note="What the picture shows, for people who can’t see it." />
        <button type="submit" disabled={isWorking || !isChanged} className={mainButtonClass}>
          Save changes
        </button>
      </form>
      <OutcomeLine outcome={outcome} className="px-0 pb-0 pt-2" />
      <DeleteLink disabled={isWorking} onClick={() => setAsking(true)}>
        Delete the picture
      </DeleteLink>
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Delete ${picture.originalFileName}?`}
        text="The file is removed, and anything that uses its address shows nothing. This can’t be undone."
        action="Delete it"
        onConfirm={() => void run(() => deletePicture(picture.id), onDeleted, "It wasn’t deleted. Try again.")}
      />
    </div>
  );
}
