import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Crown, Trophy, X, Zap, type LucideIcon } from "lucide-react";
import { MainNav } from "@/components/navigation/main-nav";
import { PublicHero } from "@/components/site/public-hero";
import { SectionHeader } from "@/components/site/section-header";
import { PublicCard } from "@/components/site/public-card";
import { CtaRow } from "@/components/site/cta-row";
import { BETA_SIGNUP_HREF } from "@/components/landing/data";
import type { PlanType } from "@/lib/plan-features";
import { PLANS, tokensLine } from "@/lib/plans";
import { generateSEO } from "@/lib/seo";
import { pageMetadata } from "@/lib/site/metadata";
import { PRICING } from "@/lib/site/pricing";

export const metadata: Metadata = process.env.UI_V2_PRICING === "1" ? pageMetadata("/pricing", PRICING.meta) : generateSEO({
  title: "Pricing — Free Sim Racing Telemetry",
  description:
    "Recording and analysing your own sim laps is free, with every channel your sim sends. Paid plans add other drivers' laps, coaching tips, OBS overlays and spectating.",
  url: "/pricing",
  keywords: [
    "sim racing telemetry pricing",
    "free lap analysis",
    "ACC telemetry",
    "iRacing telemetry",
  ],
});

const LOOK: Record<PlanType, { icon: LucideIcon; period: string; cta: { label: string; href: string }; accent: boolean }> = {
  BASIC: { icon: Zap, period: "forever", cta: { label: "Join the beta", href: BETA_SIGNUP_HREF }, accent: false },
  PRO: { icon: Trophy, period: "month", cta: { label: "Tell me when it opens", href: "/contact" }, accent: true },
  ELITE: { icon: Crown, period: "month", cta: { label: "Tell me when it opens", href: "/contact" }, accent: false },
};

const faqs = [
  { q: "Can I buy a paid plan today?", a: "Not yet. Write to us and we'll tell you when they open." },
  { q: "Will the free plan stay free?", a: "Yes. Recording, keeping and analysing your own laps is free, with every channel your sim sends. We don't delete your older sessions." },
  { q: "What does paying get me?", a: "Other drivers: their laps next to yours, coaching tips for each lap, overlays for your stream and live sessions to watch." },
  { q: "What are tokens for?", a: "Making plots from past F1 sessions in the plot generator. Your own laps never cost tokens." },
  { q: "Where does the data come from?", a: "Your laps come from Turn One Link, on your PC. The F1 Archive is session data we processed before October 2026. Turn One is unofficial and has no data licence from Formula 1." },
  { q: "Why are recent F1 sessions missing?", a: "Since October 2026 F1's timing archive needs a paid F1 TV login, and its terms don't allow reuse on other sites. Sessions processed before then stay available." },
];

export default async function PricingPage() {
  if (process.env.UI_V2_PRICING === "1") {
    const { PricingPage: Page } = await import("@/components/site-v2/pages/pricing");
    return <Page />;
  }
  return (
    <div className="min-h-screen bg-black">
      <MainNav />

      <PublicHero
        eyebrow="Free for your own laps"
        title="Your own laps are free."
        subtitle="Record them, keep them and analyse them in full. Paid plans add other drivers, coaching tips and streaming. They aren't on sale yet."
        backgroundImage="/turn-one-car/2026-turn-one-car/0002.webp"
        cta={
          <CtaRow
            primary={{ label: "Join the beta", href: BETA_SIGNUP_HREF }}
            secondary={{ label: "Talk to us", href: "/contact" }}
          />
        }
      />

      <main className="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <section className="space-y-6">
          <SectionHeader
            eyebrow="Plans"
            title="Three plans"
            subtitle="Start on Enthusiast. Move up when you want to measure yourself against other drivers."
          />

          <div className="grid gap-4 md:grid-cols-3">
            {PLANS.map((p) => {
              const look = LOOK[p.type];
              return (
                <PublicCard key={p.type} accent={look.accent} className="flex flex-col p-6">
                  <div className="flex h-10 w-10 items-center justify-center border border-zinc-800 bg-zinc-900">
                    <look.icon className="h-4 w-4 text-primary" />
                  </div>

                  <p className="mt-4 text-base font-bold uppercase tracking-tight">{p.name}</p>
                  <p className="mt-1 min-h-[40px] text-xs text-zinc-400">{p.tagline}</p>

                  <div className="mt-5 flex items-baseline gap-1 border-t border-zinc-800 pt-4">
                    <span className="font-mono text-4xl font-black tabular-nums text-primary">${p.price}</span>
                    <span className="text-xs text-zinc-500">/{look.period}</span>
                  </div>

                  <ul className="mt-5 flex-1 space-y-2">
                    {[...p.includes, tokensLine(p)].map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-zinc-200">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                        {f}
                      </li>
                    ))}
                    {p.excludes.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-xs text-zinc-500">
                        <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-600" aria-hidden />
                        <span>
                          <span className="sr-only">Not included: </span>
                          {f}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <Link
                    href={look.cta.href}
                    className={`mt-6 inline-flex items-center justify-center gap-2 border px-4 py-2 text-xs font-medium uppercase tracking-wider transition-colors ${
                      look.accent
                        ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                        : "border-zinc-700 bg-transparent text-zinc-200 hover:border-zinc-500 hover:bg-zinc-900"
                    }`}
                  >
                    {look.cta.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </PublicCard>
              );
            })}
          </div>

          <p className="text-sm text-zinc-400">
            Creators and leagues:{" "}
            <Link href="/contact" className="text-zinc-200 underline underline-offset-4 hover:text-white">
              talk to us
            </Link>
            .
          </p>
        </section>

        {/* FAQ */}
        <section className="space-y-6">
          <SectionHeader eyebrow="FAQ" title="Everything you might ask" />
          <div className="grid gap-3 md:grid-cols-2">
            {faqs.map((f) => (
              <PublicCard key={f.q} className="p-5">
                <p className="text-sm font-bold text-primary">{f.q}</p>
                <p className="mt-2 text-sm text-zinc-400">{f.a}</p>
              </PublicCard>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="border border-zinc-800 bg-zinc-950 px-6 py-12 text-center sm:px-12">
          <h2 className="text-3xl font-black uppercase tracking-tight sm:text-4xl">Start with your next lap</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400">
            The closed beta takes 20 to 50 drivers from January 2027. You need a Windows PC with your sim, or a console
            running F1 25 on the same network.
          </p>
          <div className="mt-6 flex justify-center">
            <CtaRow
              primary={{ label: "Join the beta", href: BETA_SIGNUP_HREF }}
              secondary={{ label: "Talk to us", href: "/contact" }}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
