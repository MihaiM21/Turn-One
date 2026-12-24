import type { Metadata } from "next";

import { AuthScene } from "@/components/site-v2/auth/auth-scene";
import { JoinForm } from "@/components/site-v2/auth/join";
import { JOIN_PAGE } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/signup", JOIN_PAGE.meta);

export default function Page() {
  return (
    <AuthScene show="hands" title={JOIN_PAGE.title}>
      <JoinForm />
    </AuthScene>
  );
}
