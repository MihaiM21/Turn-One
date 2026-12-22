import Link from "next/link";

import { CookieSettingsButton } from "@/components/analytics/cookie-settings-button";
import { LegalDisclaimer } from "@/components/footer/legal-disclaimer";
import { SITE_FOOTER } from "@/lib/navigation/site-nav";
import { SOCIAL_LINKS } from "@/lib/social-links";

const SOCIAL = [
  { href: SOCIAL_LINKS.youtube, label: "YouTube" },
  { href: SOCIAL_LINKS.instagram, label: "Instagram" },
  { href: SOCIAL_LINKS.discord, label: "Discord" },
  { href: SOCIAL_LINKS.twitter, label: "X" },
];

const link = "inline-flex min-h-11 items-center text-ink-mid transition-colors hover:text-white";

export function SiteFooter() {
  return (
    <footer className="gutter relative z-[1] border-t border-[#2e2e2e] bg-background py-10 text-base">
      <ul className="flex flex-wrap gap-x-7">
        {SITE_FOOTER.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className={link}>
              {item.label}
            </Link>
          </li>
        ))}
        <li>
          <CookieSettingsButton className={link} />
        </li>
      </ul>
      <ul className="flex flex-wrap gap-x-7">
        {SOCIAL.map((item) => (
          <li key={item.label}>
            <a href={item.href} target="_blank" rel="noopener noreferrer" className={link}>
              {item.label}
            </a>
          </li>
        ))}
      </ul>
      <LegalDisclaimer className="mt-6 max-w-[90ch] !text-sm !text-ink-dim" />
    </footer>
  );
}
