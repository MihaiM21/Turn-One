"use client";

import { format } from "date-fns";
import { useEffect, useState } from "react";

import { buttonClass } from "@/components/workbench/button";
import { Choice, Choices, Pages } from "@/components/workbench/choices";
import { Confirm } from "@/components/workbench/confirm";
import { DataTable, None, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import type { useAnswer } from "@/hooks/use-answer";
import { useIsWide } from "@/hooks/use-is-wide";
import { count, problemText } from "@/lib/admin/laps";
import { accountsCsv, deleteAccount, isShown, narrow, ORDERS, PER_PAGE, PLANS, ROLES, SHOWS, type Account, type AccountFilters, type Show } from "@/lib/admin/users";
import { day } from "@/lib/admin/words";
import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";
import { ADMIN_PANEL_PANELS } from "@/lib/workbench/levels";

import { LoadProblem, OutcomeLine, Search, type Outcome } from "./parts";

const SHOW_NAMES: Record<Show, string> = { all: "All", active: "Seen this week", quiet: "Not seen this week", new: "New this week" };

interface PeoplePanelProps {
  accounts: ReturnType<typeof useAnswer<Account[]>>;
  filters: AccountFilters;
  write: (changes: Record<string, string | null>) => void;
  picked: string | null;
  ticked: ReadonlySet<string>;
  onTick: (ticked: ReadonlySet<string>) => void;
}

export function PeoplePanel({ accounts, filters, write, picked, ticked, onTick }: PeoplePanelProps) {
  const isWide = useIsWide();
  const [isAsking, setAsking] = useState(false);
  const [isWorking, setWorking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const all = accounts.data;
  const found = all ? narrow(all, filters) : [];
  const pages = Math.max(1, Math.ceil(found.length / filters.per));
  const page = Math.min(filters.page, pages);
  const rows = found.slice((page - 1) * filters.per, page * filters.per);
  const filter = (change: Record<string, string | null>) => write({ page: null, ...change });

  // A deletion can leave the page you were on empty.
  const isPastTheEnd = !!all && filters.page > pages;
  useEffect(() => {
    if (isPastTheEnd) write({ page: pages > 1 ? String(pages) : null });
  });

  const tick = (id: string) => {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    onTick(next);
  };

  async function removeTicked() {
    setWorking(true);
    setOutcome(null);
    let done = 0;
    const left = new Set<string>();
    let reason = "";
    for (const id of ticked) {
      try {
        await deleteAccount(id);
        done++;
      } catch (error) {
        left.add(id);
        reason = problemText(error, "");
      }
    }
    onTick(left);
    setWorking(false);
    setOutcome({
      text: left.size ? `${count(done, "account")} deleted, ${groupThousands(left.size)} not. ${reason}`.trim() : `${count(done, "account")} deleted.`,
      isProblem: left.size > 0,
    });
    if (picked && !left.has(picked) && ticked.has(picked)) write({ user: null });
    accounts.reload();
  }

  function download() {
    const url = URL.createObjectURL(new Blob([accountsCsv(found)], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `users-export-${format(new Date(), "yyyy-MM-dd")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setOutcome({ text: `${count(found.length, "account")} exported.` });
  }

  const columns: Column<Account>[] = [
    { title: "Name", isName: true, cell: (a) => <span className="inline-block max-w-[14ch] truncate text-left align-middle font-semibold @[700px]:max-w-[20ch]">{a.username}</span> },
    { title: "Email", isName: true, cell: (a) => <span className="block max-w-[22ch] truncate">{a.email}</span>, className: "hidden @[720px]:table-cell" },
    { title: "Plan", isName: true, cell: (a) => PLANS[a.plan] ?? <None /> },
    { title: "Role", isName: true, cell: (a) => ROLES[a.role] ?? <None />, className: "hidden @[500px]:table-cell" },
    { title: "Tokens", cell: (a) => groupThousands(a.tokens), className: "hidden @[420px]:table-cell" },
    { title: "Coins", cell: (a) => groupThousands(a.coins), className: "hidden @[560px]:table-cell" },
    { title: "Joined", cell: (a) => day(a.createdAt), className: "hidden @[860px]:table-cell" },
    { title: "Last seen", cell: (a) => (a.lastLogin ? day(a.lastLogin) : <None />), className: "hidden @[620px]:table-cell" },
    {
      title: "Tick",
      hideTitle: true,
      cell: (a) => (
        <label onClick={(e) => e.stopPropagation()} className="inline-grid size-7 cursor-pointer place-items-center align-middle">
          <input type="checkbox" aria-label={`Tick ${a.username}`} checked={ticked.has(a.id)} onChange={() => tick(a.id)} className="size-4 accent-ink" />
        </label>
      ),
    },
  ];

  const controls = (
    <>
      <Select label="Role" hideLabel compact value={filters.role} options={[{ value: "", label: "All roles" }, ...ROLES.map((label, i) => ({ value: String(i), label }))]} onChange={(role) => filter({ role })} />
      <Select label="Plan" hideLabel compact value={filters.plan} options={[{ value: "", label: "All plans" }, ...PLANS.map((label, i) => ({ value: String(i), label }))]} onChange={(plan) => filter({ plan })} />
      <Search label="Find a name or email" placeholder="Name or email" value={filters.search} onSearch={(search) => filter({ search })} />
      <Select label="Order" hideLabel compact value={filters.order} options={[...ORDERS]} onChange={(order) => filter({ order: order === "newest" ? null : order })} />
      <Select label="Per page" compact value={filters.per} options={PER_PAGE.map((n) => ({ value: n as number, label: String(n) }))} onChange={(per) => filter({ per: per === 50 ? null : String(per) })} />
    </>
  );

  return (
    <Panel title={ADMIN_PANEL_PANELS.people} className="flex-1" tools={isWide ? controls : undefined}>
      {isWide ? null : <div className="flex flex-wrap gap-1.5 px-edge pb-2">{controls}</div>}
      {all ? (
        <>
          <Choices label="Which accounts">
            {SHOWS.map((show) => (
              <Choice key={show} isOn={filters.show === show} onClick={() => filter({ show: show === "all" ? null : show })} name={SHOW_NAMES[show]} number={all.filter((a) => isShown[show](a, Date.now())).length} />
            ))}
          </Choices>
          <div className="flex flex-wrap items-center gap-1.5 px-edge pb-2">
            <button type="button" disabled={!found.length} onClick={download} className={buttonClass}>
              Export CSV
            </button>
            <button type="button" onClick={accounts.reload} className={buttonClass}>
              Refresh
            </button>
            <button type="button" disabled={!rows.length} onClick={() => onTick(new Set(rows.map((a) => a.id)))} className={buttonClass}>
              Tick this page
            </button>
            {ticked.size ? (
              <>
                <span className="ml-2 text-ink-mid">{groupThousands(ticked.size)} ticked</span>
                <button type="button" disabled={isWorking} onClick={() => setAsking(true)} className={buttonClass}>
                  {isWorking ? "Deleting…" : "Delete them"}
                </button>
                <button type="button" onClick={() => onTick(new Set())} className={buttonClass}>
                  Untick all
                </button>
              </>
            ) : null}
          </div>
        </>
      ) : null}
      <OutcomeLine outcome={outcome} />
      <LoadProblem error={accounts.error} otherwise="The accounts didn’t load." onRetry={accounts.reload} />
      {!all ? (
        accounts.error ? null : <PanelNote>Loading accounts…</PanelNote>
      ) : !found.length ? (
        <div className="px-edge pb-3">
          <p className="text-ink-mid">No account matches this.</p>
          <button type="button" onClick={() => write({ page: null, search: null, role: null, plan: null, show: null })} className={cn(buttonClass, "mt-2")}>
            Show all accounts
          </button>
        </div>
      ) : (
        <>
          <DataTable columns={columns} rows={rows} rowKey={(a) => a.id} isPicked={(a) => a.id === picked} onPick={(a) => write({ user: a.id })} pickLabel={(a) => `Open ${a.username}`} />
          <Pages of="accounts" page={page} pageSize={filters.per} total={found.length} onPage={(next) => write({ page: next > 1 ? String(next) : null })} />
        </>
      )}
      <Confirm
        isOpen={isAsking}
        onOpenChange={setAsking}
        title={`Delete ${count(ticked.size, "account")}?`}
        text="The accounts and everything that belongs to them are removed. This can’t be undone."
        action="Delete them"
        onConfirm={() => void removeTicked()}
      />
    </Panel>
  );
}
