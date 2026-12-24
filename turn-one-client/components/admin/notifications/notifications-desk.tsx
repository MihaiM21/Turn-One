"use client";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { getSent } from "@/lib/admin/notifications";
import { ADMIN_NOTIFICATIONS_LAYOUTS, ADMIN_NOTIFICATIONS_PANELS, type AdminNotificationsPanelId } from "@/lib/workbench/levels";

import { SentPanel } from "./sent-panel";
import { WritePanel } from "./write-panel";

const IDS = Object.keys(ADMIN_NOTIFICATIONS_PANELS) as AdminNotificationsPanelId[];

export function AdminNotificationsDesk() {
  return (
    <AdminsOnly title={ADMIN_NOTIFICATIONS_PANELS.sent}>
      <Notifications />
    </AdminsOnly>
  );
}

function Notifications() {
  const [search, write] = useAddress();
  const sent = useAnswer("sent", getSent);

  const panel = (id: AdminNotificationsPanelId) => {
    if (id === "sent") return { node: <SentPanel sent={sent} search={search.get("search") ?? ""} type={search.get("type") ?? ""} picked={search.get("notification")} write={write} /> };
    return { node: <WritePanel onSent={sent.reload} /> };
  };
  return <Desk page="admin-notifications" ids={IDS} names={ADMIN_NOTIFICATIONS_PANELS} layouts={ADMIN_NOTIFICATIONS_LAYOUTS} panel={panel} />;
}
