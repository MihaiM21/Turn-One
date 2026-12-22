import type { Metadata } from "next"
import Link from "next/link"
import { MainNav } from "@/components/navigation/main-nav"
import { SectionHeader } from "@/components/site/section-header"
import { PublicCard } from "@/components/site/public-card"
import { LegalDisclaimer } from "@/components/footer/legal-disclaimer"
import { generateSEO } from "@/lib/seo"

export const metadata: Metadata = generateSEO({
  title: "About Turn One",
  description:
    "Turn One makes telemetry tools for sim racers and films that explain how racing works. Independent, and not affiliated with or endorsed by Formula 1.",
  url: "/about",
  keywords: ["about turn one", "sim racing telemetry", "lap analysis", "sim racing tools"],
})

const products = [
  { name: "Turn One", body: "Read your laps: where the time went, corner by corner.", href: "/features" },
  { name: "Turn One Link", body: "The Windows app that records every lap you drive.", href: "/download" },
  { name: "F1 Archive", body: "Timing and telemetry from past Formula 1 sessions.", href: "/f1" },
]

const principles = [
  { title: "The answer comes first", body: "We find what cost you the most and say so. The data stays one step behind it." },
  { title: "Real laps", body: "What we show as a lap was driven. Samples are labelled as samples." },
  { title: "Your laps are yours", body: "Sessions are private until you share them, and your own data is free to read in full." },
  { title: "Independent", body: "No connection to Formula 1, to the FIA or to any game studio." },
]

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-black">
      <MainNav />

      <main className="mx-auto max-w-5xl space-y-16 px-4 py-16 sm:px-6 lg:px-8">
        <section className="space-y-6">
          <SectionHeader
            eyebrow="About"
            title="We build instruments for people who drive"
            subtitle="Racing is full of numbers. Turn One makes the tools and the films that explain them."
          />

          <div className="grid gap-3 md:grid-cols-3">
            {products.map((p) => (
              <Link key={p.name} href={p.href} className="block">
                <PublicCard hover className="h-full p-5">
                  <p className="text-sm font-bold uppercase tracking-tight">{p.name}</p>
                  <p className="mt-2 text-sm text-zinc-400">{p.body}</p>
                </PublicCard>
              </Link>
            ))}
          </div>
        </section>

        <section className="space-y-6">
          <SectionHeader eyebrow="Principles" title="How we work" />
          <div className="grid gap-3 md:grid-cols-2">
            {principles.map((p) => (
              <PublicCard key={p.title} className="p-5">
                <p className="text-sm font-bold">{p.title}</p>
                <p className="mt-2 text-sm text-zinc-400">{p.body}</p>
              </PublicCard>
            ))}
          </div>
        </section>

        <section className="border border-zinc-800 bg-zinc-950 px-6 py-8 sm:px-10">
          <p className="text-[10px] uppercase tracking-[0.3em] text-primary">Independence</p>
          <h2 className="mt-3 text-xl font-black uppercase tracking-tight sm:text-2xl">
            Not an official F1 product
          </h2>
          <LegalDisclaimer variant="full" className="mt-4 max-w-3xl text-zinc-300" />
          <p className="mt-4 text-sm text-zinc-400">
            Read our full{" "}
            <Link href="/terms" className="text-red-400 underline-offset-4 hover:underline">
              Terms of Service
            </Link>{" "}
            for the complete trademark and intellectual property notice.
          </p>
        </section>
      </main>
    </div>
  )
}
