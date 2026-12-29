"use client";

import { format } from "date-fns";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { useShell } from "@/components/shell/shell-context";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { useLevel } from "@/hooks/use-level";
import { formatLapTime } from "@/lib/lap/format";
import { deleteSession, type SimSession } from "@/lib/simracing/api";
import { carName, sessionKind } from "@/lib/simracing/names";
import { useSimFilter } from "@/lib/simracing/sim-filter";
import { matchesSimFilter, simLabel } from "@/lib/simracing/sims";
import { cn } from "@/lib/utils";
import { LAPS_PANELS } from "@/lib/workbench/levels";

interface SessionsPanelProps {
  /** The one whose laps are beside the table. */
  current?: string | null;
  onOpen: (session: SimSession) => void;
  /** What a row does, for screen readers: "Open" or "Show the laps of". */
  verb: string;
  /** Adds picking several and deleting them. */
  canDelete?: boolean;
  empty: ReactNode;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Every session of yours that the sim filter lets through, in a table you can sort and search. */
export function SessionsPanel({ current, onOpen, verb, canDelete = false, empty }: SessionsPanelProps) {
  const { all, forget } = useShell().sessions;
  const { filter } = useSimFilter();
  const level = useLevel();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [isAsking, setAsking] = useState(false);

  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/);
    return (all ?? []).filter((s) => {
      const text = `${s.track} ${carName(s.carModel)} ${simLabel(s.source)}`.toLowerCase();
      return matchesSimFilter(s.source, filter) && words.every((word) => text.includes(word));
    });
  }, [all, filter, query]);

  const isMore = level !== "new";
  const columns: Column<SimSession>[] = [
    {
      title: "Track",
      isName: true,
      value: (s) => s.track,
      cell: (s) => (
        <span className="flex items-center gap-2">
          {picked ? <Tick isOn={picked.has(s.id)} /> : null}
          <b className="font-semibold">{s.track || "Unknown track"}</b>
          {s.isActive ? <span className="font-semibold text-gained">Live</span> : null}
        </span>
      ),
    },
    { title: "Best lap", isLowFirst: true, value: (s) => s.bestLapMs || null, cell: (s) => (s.bestLapMs ? <b className="font-semibold">{formatLapTime(s.bestLapMs)}</b> : <None />) },
    { title: "Sim", isName: true, value: (s) => simLabel(s.source), cell: (s) => simLabel(s.source), className: "hidden pl-edge @[380px]:table-cell" },
    { title: "Car", isName: true, value: (s) => carName(s.carModel), cell: (s) => carName(s.carModel) || <None />, className: "hidden max-w-[220px] truncate @[540px]:table-cell" },
    ...(level === "advanced" || level === "expert"
      ? [{ title: "Kind", isName: true, value: sessionKind, cell: (s: SimSession) => sessionKind(s) || <None />, className: "hidden @[680px]:table-cell" }]
      : []),
    ...(isMore ? [{ title: "Laps", value: (s: SimSession) => s.lapCount, cell: (s: SimSession) => s.lapCount, className: "hidden @[430px]:table-cell" }] : []),
    { title: "Driven", value: (s) => Date.parse(s.startedAt), cell: (s) => format(new Date(s.startedAt), isThisYear(s) ? "d MMM" : "d MMM yyyy") },
  ];

  const toggle = (id: string) =>
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  async function remove() {
    const ids = [...(picked ?? [])];
    const answers = await Promise.allSettled(ids.map((id) => deleteSession(id)));
    const gone = ids.filter((_, i) => answers[i].status === "fulfilled");
    forget(gone);
    setPicked(null);
    if (gone.length === ids.length) toast.success(`${count(gone.length, "session")} deleted.`);
    else toast.error(`${count(ids.length - gone.length, "session")} couldn’t be deleted. Try again.`);
  }

  const body =
    all === null ? (
      <PanelNote>Loading your sessions…</PanelNote>
    ) : all === undefined ? (
      <PanelNote>Your sessions didn’t load. Open the page again in a minute.</PanelNote>
    ) : !all.length ? (
      empty
    ) : !shown.length ? (
      <PanelNote>{query.trim() ? "No session matches that." : "No sessions in this sim yet."}</PanelNote>
    ) : (
      <>
        <DataTable
          columns={columns}
          rows={shown}
          rowKey={(s) => s.id}
          sort={{ by: "Driven", descending: true }}
          isPicked={(s) => (picked ? picked.has(s.id) : s.id === current)}
          onPick={(s) => (picked ? toggle(s.id) : onOpen(s))}
          pickLabel={(s) => `${picked ? "Pick" : verb} ${s.track || "the session"}, ${format(new Date(s.startedAt), "d MMMM")}`}
        />
        <p className="border-t border-panel-line px-edge py-2.5 text-fine text-ink-dim">
          {count(shown.length, "session")}, {count(shown.reduce((sum, s) => sum + s.lapCount, 0), "lap")}
        </p>
      </>
    );

  return (
    <Panel
      title={LAPS_PANELS.sessions}
      className="flex-1"
      tools={
        all?.length ? (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a track or car"
              aria-label="Find a track or car"
              className="h-11 w-[176px] min-w-0 rounded-key bg-panel-raised px-3 text-base text-ink placeholder:text-ink-dim stage:text-fine lg:h-7"
            />
            {canDelete ? (
              picked ? (
                <>
                  <button type="button" disabled={!picked.size} onClick={() => setAsking(true)} className={cn(toolClass, "text-lost hover:text-lost disabled:opacity-50")}>
                    Delete {picked.size || ""}
                  </button>
                  <button type="button" onClick={() => setPicked(null)} className={toolClass}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setPicked(new Set())} className={toolClass}>
                  Pick
                </button>
              )
            ) : null}
          </>
        ) : null
      }
    >
      {body}
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Delete ${count(picked?.size ?? 0, "session")}?`}
        text={`All of ${picked?.size === 1 ? "its" : "their"} laps go too. This can’t be undone.`}
        action="Delete"
        onConfirm={() => void remove()}
      />
    </Panel>
  );
}

const isThisYear = (s: SimSession) => new Date(s.startedAt).getFullYear() === new Date().getFullYear();

function Tick({ isOn }: { isOn: boolean }) {
  return (
    <span aria-hidden="true" className={cn("grid size-[15px] flex-none place-items-center rounded-chip ring-1 ring-inset ring-panel-strong", isOn && "bg-ink text-black ring-ink")}>
      {isOn ? (
        <svg viewBox="0 0 10 10" className="size-2.5 fill-none stroke-current stroke-2">
          <path d="M1.5 5.5l2.3 2.3 4.7-5.3" />
        </svg>
      ) : null}
    </span>
  );
}
