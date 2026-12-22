import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { RESET } from '@/lib/site/auth'
import { authMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_AUTH === "1" ? authMetadata("/auth/reset-password", RESET.meta) : generateSEO({
  title: 'Reset Password',
  description: 'Reset your Turn One account password.',
  url: '/auth/reset-password',
  noIndex: true,
})

export default function ResetPasswordLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
