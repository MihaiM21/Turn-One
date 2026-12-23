import type { Metadata } from "next";

import { AuthScene } from "@/components/site-v2/auth/auth-scene";
import { ResetForm } from "@/components/site-v2/auth/passwords";
import { RESET } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/reset-password", RESET.meta);

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return (
    <AuthScene show="bare" title={RESET.title}>
      <ResetForm token={typeof token === "string" ? token : ""} />
    </AuthScene>
  );
}
