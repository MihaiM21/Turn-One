"use client";

import { openConsentSettings } from "@/hooks/use-consent";

/** Opens the analytics choice again. Consent has to be as easy to take back as to give. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openConsentSettings} className={className}>
      Cookie settings
    </button>
  );
}
