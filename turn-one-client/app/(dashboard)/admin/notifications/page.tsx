import type { Metadata } from "next";

import { AdminNotificationsDesk } from "@/components/admin/notifications/notifications-desk";

export const metadata: Metadata = { title: "Notifications to drivers" };

export default function Page() {
  return <AdminNotificationsDesk />;
}
