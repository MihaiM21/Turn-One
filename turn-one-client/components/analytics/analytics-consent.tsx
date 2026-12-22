"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect } from "react";

import { answerConsent, useConsent } from "@/hooks/use-consent";

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-KY3D64KP8W";

/** OBS browser sources: nothing may be drawn over someone's stream, and a stream is not a visit. */
const isOverlay = (pathname: string | null) => !!pathname?.startsWith("/overlay");

/**
 * Google Analytics' own switch, plus its cookies. Runs whenever there is no yes: after a Decline, and
 * for cookies that visits before the consent question left behind.
 */
function stopAnalytics() {
  (window as unknown as Record<string, unknown>)[`ga-disable-${GA_ID}`] = true;
  const host = window.location.hostname;
  const domains = ["", `; domain=${host}`, `; domain=.${host.split(".").slice(-2).join(".")}`];
  for (const cookie of document.cookie.split("; ")) {
    const name = cookie.split("=")[0];
    if (name !== "_ga" && !name.startsWith("_ga_")) continue;
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
}

function GoogleAnalytics() {
  useEffect(() => {
    (window as unknown as Record<string, unknown>)[`ga-disable-${GA_ID}`] = false;
  }, []);

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
      <Script id="google-analytics" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_ID}');`}
      </Script>
    </>
  );
}

/** Asks once, loads Google Analytics only after a yes, and stops it when the answer changes. */
export function AnalyticsConsent() {
  const pathname = usePathname();
  const { status, settingsOpen } = useConsent();
  const allowed = status === "granted";

  useEffect(() => {
    if (status !== "loading" && !allowed) stopAnalytics();
  }, [status, allowed]);

  if (isOverlay(pathname)) return null;

  const button = "h-11 flex-1 rounded-md bg-white/10 px-5 text-[15px] font-semibold text-white transition-colors hover:bg-white/20";

  return (
    <>
      {allowed ? <GoogleAnalytics /> : null}
      {status === "unset" || settingsOpen ? (
        <section
          aria-label="Cookie settings"
          className="fixed inset-x-3 bottom-3 z-[60] rounded-xl border border-white/15 bg-[#0c0c0c] p-5 text-[15px] leading-normal text-[#d2d2d2] shadow-[0_18px_50px_-12px_#000] sm:right-auto sm:max-w-[400px]"
        >
          <h2 className="text-lg font-semibold text-white">Can we count your visit?</h2>
          <p className="mt-1.5">
            Google Analytics tells us which pages help. It stays off unless you allow it. We don&apos;t run ads.{" "}
            <Link href="/cookies" className="text-white underline underline-offset-4">
              Cookie policy
            </Link>
          </p>
          <div className="mt-4 flex gap-2.5">
            <button type="button" className={button} onClick={() => answerConsent(false)}>
              Decline
            </button>
            <button type="button" className={button} onClick={() => answerConsent(true)}>
              Allow
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}
