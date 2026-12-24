import type { Metadata } from "next";

import { AdminTriviaDesk } from "@/components/admin/trivia/trivia-desk";

export const metadata: Metadata = { title: "Trivia questions" };

export default function Page() {
  return <AdminTriviaDesk />;
}
