"use client";

import { useEffect, useState } from "react";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { getAccounts, getOnlineCount, getPageStatuses, readAccountFilters } from "@/lib/admin/users";
import { ADMIN_PANEL_LAYOUTS, ADMIN_PANEL_PANELS, type AdminPanelPanelId } from "@/lib/workbench/levels";

import { NumbersPanel } from "./numbers-panel";
import { PagesPanel } from "./pages-panel";
import { PeoplePanel } from "./people-panel";
import { PersonPanel } from "./person-panel";

const IDS = Object.keys(ADMIN_PANEL_PANELS) as AdminPanelPanelId[];

/** Every account, how many there are, and which pages are closed. */
export function AdminPanelDesk() {
  return (
    <AdminsOnly title={ADMIN_PANEL_PANELS.people}>
      <Admin />
    </AdminsOnly>
  );
}

function Admin() {
  const [search, write] = useAddress();
  const filters = readAccountFilters(search);
  const picked = search.get("user");
  const accounts = useAnswer("accounts", getAccounts);
  const pages = useAnswer("pages", getPageStatuses);
  const online = useAnswer("online", getOnlineCount);
  // The ticked ones stay ticked while the filters change.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());

  const { reload: askOnline } = online;
  useEffect(() => {
    const timer = setInterval(askOnline, 60_000);
    return () => clearInterval(timer);
  }, [askOnline]);

  const panel = (id: AdminPanelPanelId) => {
    if (id === "people") return { node: <PeoplePanel accounts={accounts} filters={filters} write={write} picked={picked} ticked={ticked} onTick={setTicked} /> };
    if (id === "person") {
      return {
        node: (
          <PersonPanel
            key={picked ?? "none"}
            id={picked}
            account={accounts.data?.find((a) => a.id === picked)}
            isListed={!!accounts.data}
            onChanged={accounts.reload}
            onDeleted={(gone) => {
              write({ user: null });
              setTicked((old) => new Set([...old].filter((t) => t !== gone)));
              accounts.reload();
            }}
          />
        ),
      };
    }
    if (id === "numbers") return { node: <NumbersPanel accounts={accounts} online={online.data?.count} /> };
    return { node: <PagesPanel pages={pages} /> };
  };
  return <Desk page="admin-panel" ids={IDS} names={ADMIN_PANEL_PANELS} layouts={ADMIN_PANEL_LAYOUTS} panel={panel} />;
}
