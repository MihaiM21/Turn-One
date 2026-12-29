"use client";

import { useState } from "react";

import { buttonClass, mainButtonClass } from "@/components/workbench/button";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { TextField } from "@/components/workbench/field";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import type { useAnswer } from "@/hooks/use-answer";
import { carApproval, findTargets, kilometres, mergedLine, simName, trackApproval, type ApproveForm, type SimFilter, type Target } from "@/lib/admin/catalog";
import { count, problemText } from "@/lib/admin/laps";
import { groupThousands } from "@/lib/lap/format";
import { approveCar, approveTrack, BOARD_SIMS, mergeCar, mergeTrack, type CarClassOption, type CatalogReview, type ProvisionalCar, type ProvisionalTrack } from "@/lib/simracing/leaderboards";
import { ADMIN_CATALOG_PANELS } from "@/lib/workbench/levels";

import { LoadProblem, OutcomeLine, type Outcome } from "../panel/parts";

type Kind = "track" | "car";
type Entry = ProvisionalTrack | ProvisionalCar;

const size = (entry: Entry) => ("classSlug" in entry ? (entry.classSlug?.toUpperCase() ?? null) : entry.lengthM ? kilometres(entry.lengthM) : null);
const simIds = (entry: Entry) => entry.aliases.map((a) => `${simName(a.source)}: ${a.simId}`).join(", ");

interface ReviewPanelProps {
  kind: Kind;
  sim: SimFilter;
  onSim: (sim: SimFilter) => void;
  review: ReturnType<typeof useAnswer<CatalogReview>>;
  curated: ReturnType<typeof useAnswer<{ tracks: Target[]; cars: Target[]; classes: CarClassOption[] }>>;
  picked: string | null;
  onPick: (id: string | null) => void;
  onChanged: () => void;
}

export function ReviewPanel({ kind, sim, onSim, review, curated, picked, onPick, onChanged }: ReviewPanelProps) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const title = ADMIN_CATALOG_PANELS[kind === "track" ? "tracks" : "cars"];
  const entries: Entry[] | undefined = review.data && (kind === "track" ? review.data.tracks : review.data.cars);
  const entry = entries?.find((e) => e.id === picked);

  const columns: Column<Entry>[] = [
    {
      title: "Name",
      isName: true,
      value: (e) => e.name,
      cell: (e) => <span className="inline-block max-w-[20ch] truncate text-left align-middle font-semibold @[640px]:max-w-[30ch]">{e.name}</span>,
    },
    { title: "Sim id", isName: true, cell: (e) => <span className="block max-w-[26ch] truncate text-ink-mid">{simIds(e)}</span>, className: "hidden w-full @[560px]:table-cell" },
    { title: kind === "track" ? "Length" : "Class", value: size, cell: (e) => size(e) ?? <None /> },
    { title: "Laps", value: (e) => e.lapCount, cell: (e) => groupThousands(e.lapCount) },
  ];

  return (
    <Panel
      title={title}
      className="flex-1"
      tools={
        <>
          <Select label="Sim" hideLabel compact value={sim} options={[{ value: "all", label: "All sims" }, ...BOARD_SIMS]} onChange={onSim} />
          <button type="button" onClick={onChanged} className={toolClass}>
            Refresh
          </button>
        </>
      }
    >
      <p className="max-w-[70ch] text-pretty px-edge pb-2 leading-snug text-ink-mid">
        Seen for the first time in a session. Approve it as it is, or merge it into a curated {kind} so its laps join that leaderboard.
      </p>
      <OutcomeLine outcome={outcome} />
      {entry ? (
        <EntryForm
          key={entry.id}
          kind={kind}
          entry={entry}
          targets={(kind === "track" ? curated.data?.tracks : curated.data?.cars) ?? []}
          classes={curated.data?.classes ?? []}
          onDone={(text) => {
            setOutcome({ text });
            onPick(null);
            onChanged();
          }}
          onClose={() => onPick(null)}
        />
      ) : null}
      <LoadProblem error={review.error ?? curated.error} otherwise="The catalog didn’t load." onRetry={onChanged} />
      {!entries || review.isStale ? (
        review.error ? null : <PanelNote>Loading {kind}s…</PanelNote>
      ) : !entries.length ? (
        <PanelNote>No new {kind}s for this sim.</PanelNote>
      ) : (
        <DataTable
          columns={columns}
          rows={entries}
          rowKey={(e) => e.id}
          isPicked={(e) => e.id === picked}
          onPick={(e) => {
            setOutcome(null);
            onPick(e.id);
          }}
          pickLabel={(e) => `Review ${e.name}`}
        />
      )}
    </Panel>
  );
}

interface EntryFormProps {
  kind: Kind;
  entry: Entry;
  targets: Target[];
  classes: CarClassOption[];
  onDone: (said: string) => void;
  onClose: () => void;
}

function EntryForm({ kind, entry, targets, classes, onDone, onClose }: EntryFormProps) {
  const [form, setForm] = useState<ApproveForm>({
    name: entry.name,
    slug: "",
    country: "country" in entry ? (entry.country ?? "") : "",
    lengthM: "lengthM" in entry && entry.lengthM ? String(entry.lengthM) : "",
    carClass: "classSlug" in entry ? (entry.classSlug ?? "") : "",
  });
  const [typed, setTyped] = useState("");
  const [into, setInto] = useState("");
  const [isAsking, setAsking] = useState(false);
  const [isWorking, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const field = (name: keyof ApproveForm) => ({ value: form[name], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [name]: e.target.value }) });
  const found = findTargets(targets, typed);
  const target = found.find((t) => t.slug === into);

  async function run(action: () => Promise<string>, otherwise: string) {
    setWorking(true);
    setProblem(null);
    try {
      onDone(await action());
    } catch (error) {
      setProblem(problemText(error, otherwise));
      setWorking(false);
    }
  }

  const approve = () =>
    run(async () => {
      if (kind === "track") await approveTrack(entry.id, trackApproval(form));
      else await approveCar(entry.id, carApproval(form));
      return `Approved ${form.name.trim() || entry.name}.`;
    }, "It wasn’t approved. Try again.");

  const merge = (to: Target) =>
    run(async () => {
      const result = await (kind === "track" ? mergeTrack : mergeCar)(entry.id, to.slug);
      return mergedLine(entry.name, to.name, result);
    }, "It wasn’t merged. Try again.");

  return (
    <div className="border-y border-panel-line px-edge py-3">
      <p className="font-semibold leading-snug text-ink">{entry.name}</p>
      <p className="leading-snug text-ink-dim [overflow-wrap:anywhere]">
        {entry.slug} · {simIds(entry)}
      </p>
      <form
        className="mt-2.5 grid grid-cols-2 gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void approve();
        }}
      >
        <TextField label="Name" {...field("name")} />
        <TextField label="New slug (optional)" placeholder={kind === "track" ? "lime_rock" : "bmw_m4_gt3"} note="A new slug changes the leaderboard’s address." {...field("slug")} />
        {kind === "track" ? (
          <>
            <TextField label="Country" {...field("country")} />
            <TextField label="Length in metres" inputMode="decimal" {...field("lengthM")} />
          </>
        ) : (
          <Select
            label="Class"
            value={form.carClass}
            options={[{ value: "", label: "No class" }, ...classes.map((c) => ({ value: c.slug, label: c.name }))]}
            onChange={(carClass) => setForm({ ...form, carClass })}
            className="w-fit"
          />
        )}
        <div className="col-span-2 flex flex-wrap gap-1.5">
          <button type="submit" disabled={isWorking} className={mainButtonClass}>
            Approve it
          </button>
          <button type="button" onClick={onClose} className={buttonClass}>
            Close
          </button>
        </div>
      </form>
      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-panel-line pt-3">
        <TextField
          label={`Find a curated ${kind}`}
          type="search"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setInto("");
          }}
          className="basis-[180px]"
        />
        <Select
          label="Merge into"
          value={into}
          options={[{ value: "", label: found.length ? `Pick one of ${found.length}` : "Nothing found" }, ...found.map((t) => ({ value: t.slug, label: t.detail ? `${t.name} (${t.detail})` : t.name }))]}
          onChange={setInto}
          className="max-w-full [&>select]:min-w-0 [&>select]:max-w-[26ch]"
        />
        <button type="button" disabled={!target || isWorking} onClick={() => setAsking(true)} className={buttonClass}>
          Merge it
        </button>
      </div>
      <OutcomeLine outcome={problem ? { text: problem, isProblem: true } : null} className="px-0 pb-0 pt-2" />
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Merge into ${target?.name}?`}
        text={`${entry.name} and its ${count(entry.lapCount, "lap")} move to ${target?.name} (${target?.slug}). Later sessions with the same sim id land there too. The new entry is deleted, and this can’t be undone here.`}
        action="Merge it"
        onConfirm={() => target && void merge(target)}
      />
    </div>
  );
}
