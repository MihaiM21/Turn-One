import type { Metadata } from "next";

import { AdminPredictionsDesk } from "@/components/admin/predictions/predictions-desk";

export const metadata: Metadata = { title: "Prediction results" };

export default function Page() {
  return <AdminPredictionsDesk />;
}
