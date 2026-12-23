import type { Metadata } from "next";

import { AuthScene } from "@/components/site-v2/auth/auth-scene";
import { SignInForm } from "@/components/site-v2/auth/sign-in";
import { SIGN_IN } from "@/lib/site/auth";
import { authMetadata } from "@/lib/site/metadata";

export const metadata: Metadata = authMetadata("/auth/login", SIGN_IN.meta);

export default function Page() {
  return (
    <AuthScene show="chase" title={SIGN_IN.title}>
      <SignInForm />
    </AuthScene>
  );
}
