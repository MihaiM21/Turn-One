import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed, Barlow_Semi_Condensed, JetBrains_Mono } from "next/font/google"
import type React from "react"
import { Suspense } from "react"
import './globals.css'
import { AnalyticsConsent } from "@/components/analytics/analytics-consent"
import { AuthProvider } from "@/components/auth/auth-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner";
import { PageLoadingProvider } from "@/components/providers/page-loading-provider";
import { VersionProvider } from "@/components/providers/version-provider";
import { generateSEO, generateOrganizationSchema, generateWebsiteSchema } from "@/lib/seo";
import { JsonLd } from "@/components/seo/json-ld";


// House type (t1-style): Barlow for text, Barlow Condensed for display, Barlow Semi Condensed for figures in tables,
// JetBrains Mono for readouts.
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-barlow", display: "swap" })
const barlowCondensed = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-barlow-condensed", display: "swap" })
const jetbrainsMono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "700", "800"], variable: "--font-jetbrains-mono", display: "swap" })
const barlowSemi = Barlow_Semi_Condensed({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-barlow-semi", display: "swap" })

// Enhanced SEO metadata for the entire application
export const metadata: Metadata = generateSEO({
    title: undefined, // Use default full name from config
    description: 'Turn One is sim racing telemetry for ACC, EA SPORTS F1 25 and iRacing. Turn One Link records every lap; the web shows where you lose time, corner by corner.',
    keywords: [
        'sim racing telemetry',
        'ACC telemetry',
        'F1 25 telemetry',
        'iRacing telemetry',
        'lap analysis',
    ],
});

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#d40924',
};

export default function RootLayout({ children, }: {
    children: React.ReactNode
}) {
    // Generate structured data for the organization and website
    const organizationSchema = generateOrganizationSchema();
    const websiteSchema = generateWebsiteSchema();

    return (
        // Font variables sit on <html>: Tailwind resolves --font-sans there, so on <body> they were never seen.
        <html lang="en" className={`dark ${barlow.variable} ${barlowCondensed.variable} ${barlowSemi.variable} ${jetbrainsMono.variable}`} style={{ colorScheme: "dark" }} suppressHydrationWarning>
            <head>
                {/* Structured Data for SEO */}
                <JsonLd data={[organizationSchema, websiteSchema]} />

                {/* DNS Prefetch for faster external resource loading */}
                <link rel="dns-prefetch" href="https://www.formula1.com" />
                <link rel="dns-prefetch" href="https://media.api-sports.io" />
            </head>
            <body className="font-sans antialiased">
                <ThemeProvider attribute="data-theme" themes={["t1"]} defaultTheme="t1" enableSystem={false} disableTransitionOnChange>
                    <AuthProvider>
                        <VersionProvider>
                            <PageLoadingProvider>
                                {/* No loading screen here: the browser would hold back every finished public page behind it.
                                    The app has its own in app/(dashboard)/layout.tsx. */}
                                {children}
                                <Toaster />
                                <Suspense fallback={null}>
                                    <AnalyticsConsent />
                                </Suspense>
                            </PageLoadingProvider>
                        </VersionProvider>
                    </AuthProvider>
                </ThemeProvider>
            </body>
        </html>
    )
}
