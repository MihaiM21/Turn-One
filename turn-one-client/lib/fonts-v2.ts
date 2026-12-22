import { Barlow, Barlow_Semi_Condensed, JetBrains_Mono } from "next/font/google";

/**
 * The extra weights v2 needs: bold Barlow, the readouts' heavy JetBrains Mono, and Barlow Semi
 * Condensed for figures in tables. Kept out of the root layout so today's pages render as before;
 * the first two take over the root's variables inside a v2 shell. When v2 is on everywhere, this
 * moves into `app/layout.tsx`.
 */
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-barlow", display: "swap" });
const readout = JetBrains_Mono({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-jetbrains-mono", display: "swap" });
const figures = Barlow_Semi_Condensed({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-barlow-semi", display: "swap" });

export const FONTS_V2 = `${barlow.variable} ${readout.variable} ${figures.variable}`;
