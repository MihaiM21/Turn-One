import type { Metadata } from "next";

import { CalendarDesk } from "@/components/f1-calendar/calendar-desk";

export const metadata: Metadata = { title: "Calendar" };

export default function Page() {
  return <CalendarDesk />;
}
