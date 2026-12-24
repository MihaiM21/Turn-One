import type { Metadata } from "next";

import { AuthScene } from "@/components/site-v2/auth/auth-scene";
import { ForgotForm } from "@/components/site-v2/auth/passwords";
import { FORGOT } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/forgot-password", FORGOT.meta);

export default function Page() {
  return (
    <AuthScene show="bare" title={FORGOT.title} text={FORGOT.text}>
      <ForgotForm />
    </AuthScene>
  );
}
