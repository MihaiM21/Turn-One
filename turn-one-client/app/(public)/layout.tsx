import type { ReactNode } from "react";

import { SiteShell } from "@/components/site-v2/site-shell";

/**
 * Everything a visitor can open without an account: the site, the F1 Archive and the sign-in pages.
 * They share one layout so the header, footer and 3D instrument stay mounted between them.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
