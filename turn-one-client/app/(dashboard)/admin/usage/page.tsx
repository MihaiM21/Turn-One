import type { Metadata } from "next";

import { AdminUsageDesk } from "@/components/admin/usage/usage-desk";

export const metadata: Metadata = { title: "Usage" };

export default function Page() {
  return <AdminUsageDesk />;
}
