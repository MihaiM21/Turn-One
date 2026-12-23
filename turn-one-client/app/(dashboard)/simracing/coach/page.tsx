import { CoachDesk } from "@/components/coach/coach-desk";
import { generateSEO } from "@/lib/seo";

export const metadata = generateSEO({ title: "Coach", description: "Tips on your laps, and a coach to ask about them.", url: "/simracing/coach", noIndex: true });

export default function Page() {
  return <CoachDesk />;
}
