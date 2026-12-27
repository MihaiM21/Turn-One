/** The public site's links, shared by the header, its menu and the footer. */
export interface SiteLink {
  href: string;
  label: string;
}

export const SITE_NAV: SiteLink[] = [
  { href: "/features", label: "Product" },
  // Not `/link`: that is where Turn One Link sends drivers to pair a computer.
  { href: "/download", label: "Turn One Link" },
  { href: "/pricing", label: "Pricing" },
  { href: "/news", label: "News" },
  { href: "/calendar", label: "Calendar" },
  { href: "/f1", label: "F1 Archive" },
  { href: "/company", label: "Company" },
];

export const SITE_FOOTER: SiteLink[] = [
  ...SITE_NAV,
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookies", label: "Cookies" },
];

export const SIGN_IN_HREF = "/auth/login";
/** Signing up from here also asks what they drive, for the closed beta (lib/join.ts). */
export const BETA_SIGNUP_HREF = "/auth/signup?intent=beta";

/** True on the page itself and on anything under it. */
export const isCurrent = (pathname: string | null, href: string) =>
  !!pathname && (pathname === href || pathname.startsWith(`${href}/`));
