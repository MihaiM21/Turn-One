import type { Metadata } from "next";

import { AdminPanelDesk } from "@/components/admin/panel/panel-desk";

export const metadata: Metadata = { title: "Admin" };

export default function Page() {
  return <AdminPanelDesk />;
}
