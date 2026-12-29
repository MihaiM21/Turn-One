"use client";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { getRequests, getSeries, getUsageSummary, readRange } from "@/lib/admin/usage";
import { getAccounts } from "@/lib/admin/users";
import { ADMIN_USAGE_LAYOUTS, ADMIN_USAGE_PANELS, type AdminUsagePanelId } from "@/lib/workbench/levels";

import { DaysPanel } from "./days-panel";
import { RequestsPanel } from "./requests-panel";
import { NumbersPanel, TopPanel } from "./summary-panels";

const IDS = Object.keys(ADMIN_USAGE_PANELS) as AdminUsagePanelId[];

export function AdminUsageDesk() {
  return (
    <AdminsOnly title={ADMIN_USAGE_PANELS.days}>
      <Usage />
    </AdminsOnly>
  );
}

function Usage() {
  const [search, write] = useAddress();
  const range = readRange(search.get("range"));
  const userId = search.get("user");
  const scope = { range, userId };
  const filter = search.get("search") ?? "";
  const page = Math.max(1, Math.floor(Number(search.get("page"))) || 1);
  const key = `${range.value} ${userId ?? ""}`;

  const users = useAnswer("users", getAccounts);
  const series = useAnswer(`series ${key}`, () => getSeries(scope));
  const summary = useAnswer(`summary ${key}`, () => getUsageSummary(scope));
  const requests = useAnswer(`requests ${key} ${page} ${filter}`, () => getRequests(scope, page, filter));
  const reload = () => {
    series.reload();
    summary.reload();
    requests.reload();
  };

  const panel = (id: AdminUsagePanelId) => {
    if (id === "days") return { node: <DaysPanel series={series} range={range} userId={userId} users={users.data ?? []} write={write} />, stacked: "h-[320px]" };
    if (id === "requests") return { node: <RequestsPanel requests={requests} page={page} search={filter} picked={search.get("request")} write={write} onDeleted={reload} /> };
    if (id === "numbers") return { node: <NumbersPanel summary={summary} /> };
    return { node: <TopPanel which={id} summary={summary} /> };
  };
  return <Desk page="admin-usage" ids={IDS} names={ADMIN_USAGE_PANELS} layouts={ADMIN_USAGE_LAYOUTS} panel={panel} />;
}
