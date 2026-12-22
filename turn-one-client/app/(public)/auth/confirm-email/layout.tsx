import { Metadata } from 'next'
import { generateSEO } from '@/lib/seo'
import { CONFIRM } from '@/lib/site/auth'
import { authMetadata } from '@/lib/site/metadata'


export const metadata: Metadata = process.env.UI_V2_AUTH === "1" ? authMetadata("/auth/confirm-email", CONFIRM.meta) : generateSEO({
  title: 'Confirm Email',
  description: 'Confirm your Turn One account email address.',
  url: '/auth/confirm-email',
  noIndex: true,
})

export default function ConfirmEmailLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
