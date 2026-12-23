import { Suspense } from "react";

import { GeneratorDesk } from "@/components/generator/generator-desk";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <GeneratorDesk />
    </Suspense>
  );
}
