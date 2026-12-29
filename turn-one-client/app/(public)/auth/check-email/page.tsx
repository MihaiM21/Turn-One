import type { Metadata } from "next";

import { AuthScene } from "@/components/site-v2/auth/auth-scene";
import { SMALL } from "@/components/site-v2/ui";
import { CHECK_EMAIL } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/check-email", CHECK_EMAIL.meta);

export default function Page() {
  return (
    <AuthScene show="profile" title={CHECK_EMAIL.title} text={CHECK_EMAIL.text}>
      <p className={SMALL}>{CHECK_EMAIL.help}</p>
    </AuthScene>
  );
}
