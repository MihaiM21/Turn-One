import type { Metadata } from "next";

import { ConfirmEmail } from "@/components/site-v2/auth/confirm-email";
import { CONFIRM } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/confirm-email", CONFIRM.meta);

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <ConfirmEmail token={typeof token === "string" ? token : ""} />;
}
