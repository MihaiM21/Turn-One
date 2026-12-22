import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { FORGOT } from '@/lib/site/auth'
import { authMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_AUTH === "1" ? authMetadata("/auth/forgot-password", FORGOT.meta) : generateSEO({
  title: 'Forgot Password',
  description: 'Reset your Turn One account password.',
  url: '/auth/forgot-password',
  noIndex: true,
})

export default function ForgotPasswordLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
