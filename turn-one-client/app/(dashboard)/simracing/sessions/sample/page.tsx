import type { Metadata } from "next";

import { SampleLapDesk } from "@/components/lap/sample-desk";

export const metadata: Metadata = { title: "Sample lap", robots: { index: false, follow: false } };

/** The recorded lap from the public site, in the app's own tool: something to open before you have laps yourself. */
export default function Page() {
  return <SampleLapDesk />;
}
