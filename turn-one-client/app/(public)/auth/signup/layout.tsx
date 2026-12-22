import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { JOIN_PAGE } from '@/lib/site/auth'
import { authMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_AUTH === "1" ? authMetadata("/auth/signup", JOIN_PAGE.meta) : generateSEO({
  title: 'Sign Up - Create Your Account',
  description: 'Create your free Turn One account to access F1 live timing, telemetry analysis, and comprehensive race data.',
  url: '/auth/signup',
  noIndex: true,
})

export default function SignUpLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
