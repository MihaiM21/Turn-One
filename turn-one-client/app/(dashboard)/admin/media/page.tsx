import type { Metadata } from "next";

import { AdminMediaDesk } from "@/components/admin/media/media-desk";

export const metadata: Metadata = { title: "Media" };

export default function Page() {
  return <AdminMediaDesk />;
}
