import type { ReactNode } from "react";

/**
 * Everything a visitor can open without an account: the site, the F1 Archive and the sign-in pages.
 * They share one layout so the v2 header, footer and 3D instrument stay mounted between them.
 */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  // A build-time constant (next.config.ts), not `isV2("site")`: the import below is left out of the
  // bundle while the part is off. A static import would load the v2 fonts on today's pages.
  if (process.env.UI_V2_SITE === "1") {
    const { SiteShell } = await import("@/components/site-v2/site-shell");
    return <SiteShell>{children}</SiteShell>;
  }
  return children;
}
