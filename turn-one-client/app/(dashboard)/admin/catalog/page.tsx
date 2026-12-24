import type { Metadata } from "next";

import { AdminCatalogDesk } from "@/components/admin/catalog/catalog-desk";

export const metadata: Metadata = { title: "Catalog review" };

export default function Page() {
  return <AdminCatalogDesk />;
}
