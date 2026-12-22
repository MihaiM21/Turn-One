import { BETA_SIGNUP_HREF } from "@/components/landing/data";
import { isV2 } from "@/lib/ui-v2";

/** The public site's links, shared by the v2 header, its menu and the footer. */
export interface SiteLink {
  href: string;
  label: string;
}

export const SITE_NAV: SiteLink[] = [
  { href: "/features", label: "Product" },
  // Not `/link`: that is where Turn One Link sends drivers to pair a computer.
  { href: "/download", label: "Turn One Link" },
  { href: "/pricing", label: "Pricing" },
  { href: "/f1", label: "F1 Archive" },
  { href: isV2("company") ? "/company" : "/about", label: "Company" },
];

export const SITE_FOOTER: SiteLink[] = [
  ...SITE_NAV,
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookies", label: "Cookies" },
];

export const SIGN_IN_HREF = "/auth/login";
export { BETA_SIGNUP_HREF };

/** True on the page itself and on anything under it. */
export const isCurrent = (pathname: string | null, href: string) =>
  !!pathname && (pathname === href || pathname.startsWith(`${href}/`));
