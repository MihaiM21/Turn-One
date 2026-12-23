import type { Metadata } from "next";

import { AdminBetaDesk } from "@/components/admin/beta/beta-desk";

export const metadata: Metadata = { title: "Beta applications" };

export default function Page() {
  return <AdminBetaDesk />;
}
