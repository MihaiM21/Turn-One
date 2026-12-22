import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { CONTACT } from '@/lib/site/company'
import { pageMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_COMPANY === "1" ? pageMetadata("/contact", CONTACT.meta) : generateSEO({
  title: 'Contact Us',
  description: 'Get in touch with Turn One about F1 analysis, sim racing telemetry, Turn One Link, collaborations or feedback.',
  url: '/contact',
  keywords: [
    'F1 support',
    'Formula 1 contact',
    'F1 telemetry support',
    'sim racing telemetry support',
  ],
})

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
