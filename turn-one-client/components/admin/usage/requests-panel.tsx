"use client";

import { useState } from "react";

import { buttonClass } from "@/components/workbench/button";
import { Pages } from "@/components/workbench/choices";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { TextField } from "@/components/workbench/field";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Switch } from "@/components/workbench/setting";
import { useAnswer } from "@/hooks/use-answer";
import type { TelemetryLogSettings, TelemetryRequest, TelemetryRequestPage } from "@/lib/adminService";
import { count, problemText } from "@/lib/admin/laps";
import { deleteRequest, getRetention, putRetention, sessionName } from "@/lib/admin/usage";
import { dayAndTime, wholeNumber } from "@/lib/admin/words";
import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";
import { ADMIN_USAGE_PANELS } from "@/lib/workbench/levels";

import { DeleteLink, LoadProblem, OutcomeLine, Search, type Outcome } from "../panel/parts";

const COLUMNS: Column<TelemetryRequest>[] = [
  { title: "Driver", isName: true, cell: (r) => <span className="inline-block max-w-[14ch] truncate text-left align-middle font-semibold">{r.username}</span> },
  { title: "Plot", isName: true, cell: (r) => <span className="block max-w-[18ch] truncate">{r.plotType}</span> },
  { title: "Session", isName: true, cell: (r) => <span className="block max-w-[30ch] truncate">{sessionName(r)}</span>, className: "hidden w-full @[700px]:table-cell" },
  { title: "Drivers in it", isName: true, cell: (r) => (r.drivers ? <span className="block max-w-[16ch] truncate">{r.drivers}</span> : <None />), className: "hidden @[900px]:table-cell" },
  { title: "Took", cell: (r) => `${groupThousands(r.durationMs)} ms`, className: "hidden @[560px]:table-cell" },
  { title: "Result", isName: true, cell: (r) => (r.success ? "Worked" : <span className="text-lost">Failed</span>) },
  { title: "When", cell: (r) => dayAndTime(r.createdAt), className: "hidden @[460px]:table-cell" },
];

interface RequestsPanelProps {
  requests: ReturnType<typeof useAnswer<TelemetryRequestPage>>;
  page: number;
  search: string;
  picked: string | null;
  write: (changes: Record<string, string | null>) => void;
  onDeleted: () => void;
}

export function RequestsPanel({ requests, page, search, picked, write, onDeleted }: RequestsPanelProps) {
  const [isAsking, setAsking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const found = requests.data;
  const shown = found?.items.find((r) => r.id === picked);

  async function remove(id: string) {
    setOutcome(null);
    try {
      await deleteRequest(id);
      write({ request: null });
      setOutcome({ text: "The log entry is deleted." });
      onDeleted();
    } catch (error) {
      setOutcome({ text: problemText(error, "It wasn’t deleted. Try again."), isProblem: true });
    }
  }

  return (
    <Panel
      title={ADMIN_USAGE_PANELS.requests}
      className="flex-1"
      tools={<Search label="Find a driver, plot, event or session" placeholder="Driver, plot or event" value={search} onSearch={(typed) => write({ search: typed, page: null })} />}
    >
      <OutcomeLine outcome={outcome} />
      {shown ? (
        <div className="mb-2 border-y border-panel-line px-edge py-2.5">
          <p className="font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
            {shown.plotType} for {shown.username}
          </p>
          <p className="leading-snug text-ink-mid">
            {sessionName(shown)}
            {shown.drivers ? `, ${shown.drivers}` : ""} · {groupThousands(shown.durationMs)} ms · {count(shown.tokensUsed, "token")} · {dayAndTime(shown.createdAt)}
          </p>
          {shown.success ? null : <p className="mt-1 leading-snug text-lost [overflow-wrap:anywhere]">{shown.errorMessage || "It failed, and no reason was kept."}</p>}
          <DeleteLink onClick={() => setAsking(true)}>Delete the log entry</DeleteLink>
        </div>
      ) : null}
      <LoadProblem error={requests.error} otherwise="The requests didn’t load." onRetry={requests.reload} />
      {!found ? (
        requests.error ? null : <PanelNote>Loading requests…</PanelNote>
      ) : !found.totalCount ? (
        <PanelNote>{search ? "No request matches this." : "No requests in this period."}</PanelNote>
      ) : (
        <div className={cn(requests.isStale && "opacity-50")}>
          <DataTable
            columns={COLUMNS}
            rows={found.items}
            rowKey={(r) => r.id}
            isPicked={(r) => r.id === picked}
            onPick={(r) => {
              setOutcome(null);
              write({ request: r.id === picked ? null : r.id });
            }}
            pickLabel={(r) => `Request by ${r.username} for ${r.plotType}`}
          />
          <Pages of="requests" page={page} pageSize={found.pageSize} total={found.totalCount} onPage={(next) => write({ page: next > 1 ? String(next) : null })} />
        </div>
      )}
      <Retention />
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title="Delete this log entry?"
        text="The record of the request is removed. This can’t be undone."
        action="Delete it"
        onConfirm={() => shown && void remove(shown.id)}
      />
    </Panel>
  );
}

/** How long requests are kept. */
function Retention() {
  const settings = useAnswer("retention", getRetention);
  // Kept here: the form starts again from what was saved.
  const [isSaved, setSaved] = useState(false);
  return (
    <div className="border-t border-panel-line px-edge py-3">
      <p className="font-semibold text-ink">How long requests are kept</p>
      {settings.data ? (
        <>
          <RetentionForm
            key={settings.data.updatedAt}
            settings={settings.data}
            onSaved={(next) => {
              setSaved(true);
              settings.put(next);
            }}
          />
          <OutcomeLine outcome={isSaved ? { text: "Saved." } : null} className="px-0 pb-0 pt-1" />
        </>
      ) : settings.error ? (
        <div role="alert">
          <p className="mt-1 leading-snug text-lost">{problemText(settings.error, "This setting didn’t load.")}</p>
          <button type="button" onClick={settings.reload} className={cn(buttonClass, "mt-2")}>
            Try again
          </button>
        </div>
      ) : (
        <p className="mt-1 text-ink-mid">Loading the setting…</p>
      )}
    </div>
  );
}

function RetentionForm({ settings, onSaved }: { settings: TelemetryLogSettings; onSaved: (next: TelemetryLogSettings) => void }) {
  const [days, setDays] = useState(String(settings.retentionDays));
  const [isOn, setOn] = useState(settings.autoDeleteEnabled);
  const [isWorking, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const value = wholeNumber(days);

  async function save(next: number) {
    setWorking(true);
    setProblem(null);
    try {
      onSaved(await putRetention(next, isOn));
    } catch (error) {
      setProblem(problemText(error, "The setting didn’t save. Try again."));
    } finally {
      setWorking(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (value) void save(value);
      }}
    >
      <p className="max-w-[60ch] text-pretty leading-snug text-ink-mid">With automatic deleting on, older requests are removed every hour. Last changed {dayAndTime(settings.updatedAt)}.</p>
      <div className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2">
        <TextField label="Days kept" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className="w-[110px]" />
        <div className="flex items-center gap-2">
          <Switch label="Delete old requests automatically" isOn={isOn} onChange={setOn} />
          <span aria-hidden="true" className="text-ink-mid">
            Delete old ones automatically
          </span>
        </div>
        <button type="submit" disabled={isWorking || !value} className={buttonClass}>
          Save
        </button>
      </div>
      {value ? null : <p className="mt-1 text-lost">Type a number of days, 1 or more.</p>}
      <OutcomeLine outcome={problem ? { text: problem, isProblem: true } : null} className="px-0 pb-0 pt-1" />
    </form>
  );
}
