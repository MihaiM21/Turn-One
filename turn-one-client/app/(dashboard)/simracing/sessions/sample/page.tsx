import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Sample lap", robots: { index: false, follow: false } };

/** The recorded lap from the public site, in the app's own tool: something to open before you have laps yourself. */
export default async function Page() {
  if (process.env.UI_V2_SHELL !== "1") notFound();
  const { SampleLapDesk } = await import("@/components/lap/sample-desk");
  return <SampleLapDesk />;
}
