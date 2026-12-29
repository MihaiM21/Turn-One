import type { Metadata } from "next";

import { F1Desk } from "@/components/f1-home/f1-desk";

export const metadata: Metadata = { title: "Latest session" };

export default function Page() {
  return <F1Desk />;
}
