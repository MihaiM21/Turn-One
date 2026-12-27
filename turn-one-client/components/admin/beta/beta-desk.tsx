"use client";

import { useState } from "react";

import { AdminsOnly } from "@/components/admin/admins-only";
import { ApplicationPanel } from "@/components/admin/beta/application-panel";
import { Choice, Choices } from "@/components/workbench/choices";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Desk } from "@/components/workbench/desk";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { BETA_FILTERS, betaCount, betaLine, optionLabel, readBetaFilter, STATUS_WORDS } from "@/lib/admin/beta";
import { day } from "@/lib/admin/words";
import { BETA_INPUTS, BETA_PLATFORMS, BETA_SIMS, listBetaApplications, type AdminBetaApplication } from "@/lib/simracing/api";
import { ADMIN_BETA_LAYOUTS, ADMIN_BETA_PANELS, type AdminBetaPanelId } from "@/lib/workbench/levels";

import { LoadProblem } from "../panel/parts";

const IDS = Object.keys(ADMIN_BETA_PANELS) as AdminBetaPanelId[];

const COLUMNS: Column<AdminBetaApplication>[] = [
  { title: "Driver", isName: true, value: (a) => a.username, cell: (a) => <span className="inline-block max-w-[16ch] truncate text-left align-middle font-semibold">{a.username}</span> },
  { title: "Sims", isName: true, cell: (a) => <span className="block max-w-[30ch] truncate">{a.sims.map((s) => optionLabel(BETA_SIMS, s)).join(", ")}</span>, className: "w-full" },
  { title: "Platform", isName: true, cell: (a) => optionLabel(BETA_PLATFORMS, a.platform), className: "hidden @[560px]:table-cell" },
  { title: "Input", isName: true, cell: (a) => optionLabel(BETA_INPUTS, a.input), className: "hidden @[640px]:table-cell" },
  { title: "Applied", value: (a) => a.createdAt, cell: (a) => day(a.createdAt), className: "hidden @[420px]:table-cell" },
  { title: "Status", isName: true, cell: (a) => <span className={a.status === "pending" ? "text-ink" : "text-ink-dim"}>{STATUS_WORDS[a.status]}</span> },
];

/** Who wants into the closed beta, and who gets in. */
export function AdminBetaDesk() {
  return (
    <AdminsOnly title={ADMIN_BETA_PANELS.applications}>
      <Beta />
    </AdminsOnly>
  );
}

function Beta() {
  const [search, write] = useAddress();
  const filter = readBetaFilter(search.get("status"));
  const picked = search.get("application");
  // All of them at once, so the one being read stays when its status changes.
  const list = useAnswer("beta", () => listBetaApplications());
  const [said, setSaid] = useState<string | null>(null);
  const data = list.data;
  const rows = data?.items.filter((a) => filter === "all" || a.status === filter) ?? [];

  const panel = (id: AdminBetaPanelId) => {
    if (id === "applications") {
      return {
        node: (
          <Panel title={ADMIN_BETA_PANELS.applications} className="flex-1">
            <LoadProblem error={list.error} otherwise="The applications didn’t load." onRetry={list.reload} />
            {!data ? (
              list.error ? null : <PanelNote>Loading applications…</PanelNote>
            ) : (
              <>
                <p className="px-edge pb-2 text-[1.07em] text-ink">{betaLine(data)}</p>
                <Choices label="Which applications">
                  {BETA_FILTERS.map((f) => (
                    <Choice key={f.value} isOn={filter === f.value} onClick={() => write({ status: f.value === "pending" ? null : f.value })} name={f.name} number={betaCount(data, f.value)} />
                  ))}
                </Choices>
                {rows.length ? (
                  <DataTable
                    columns={COLUMNS}
                    rows={rows}
                    rowKey={(a) => a.id}
                    isPicked={(a) => a.id === picked}
                    onPick={(a) => {
                      setSaid(null);
                      write({ application: a.id });
                    }}
                    pickLabel={(a) => `Read the application from ${a.username}`}
                  />
                ) : (
                  <PanelNote>There is no application here.</PanelNote>
                )}
              </>
            )}
          </Panel>
        ),
      };
    }
    return {
      node: (
        <ApplicationPanel
          key={picked ?? "none"}
          id={picked}
          application={data?.items.find((a) => a.id === picked)}
          isListed={!!data}
          said={said}
          onDecided={(text) => {
            setSaid(text);
            list.reload();
          }}
        />
      ),
    };
  };
  return <Desk page="admin-beta" ids={IDS} names={ADMIN_BETA_PANELS} layouts={ADMIN_BETA_LAYOUTS} panel={panel} />;
}
