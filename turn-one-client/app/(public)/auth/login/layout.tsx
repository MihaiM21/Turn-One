import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { SIGN_IN } from '@/lib/site/auth'
import { authMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_AUTH === "1" ? authMetadata("/auth/login", SIGN_IN.meta) : generateSEO({
  title: 'Login - Access Your Account',
  description: 'Login to your Turn One account to access F1 live timing and telemetry analysis.',
  url: '/auth/login',
  noIndex: true,
})

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
