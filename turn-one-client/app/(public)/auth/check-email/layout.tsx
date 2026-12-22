import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { CHECK_EMAIL } from '@/lib/site/auth'
import { authMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_AUTH === "1" ? authMetadata("/auth/check-email", CHECK_EMAIL.meta) : generateSEO({
  title: 'Check Your Email',
  description: 'Check your email to complete the verification process.',
  url: '/auth/check-email',
  noIndex: true,
})

export default function CheckEmailLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
