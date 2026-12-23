import { Suspense } from "react";

import { AnalysisDesk } from "@/components/analysis/analysis-desk";

export default function Page() {
  return (
    <Suspense>
      <AnalysisDesk />
    </Suspense>
  );
}
