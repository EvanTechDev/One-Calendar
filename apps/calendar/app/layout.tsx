import './globals.css'
import { Instrument_Sans, Inter } from 'next/font/google'
import { headers } from 'next/headers'
import { cn } from '@zntr/utils'
import { ThemeProvider } from '@/components/theme-provider'
import { PwaProvider } from '@/components/pwa-provider'
import { Toaster } from '@zntr/ui/sonner'
import { SwrProvider } from '@zntr/shared/calendar/components/providers/swr-provider'
import type { Metadata } from 'next'
import type React from 'react'
import { AVAILABLE_THEMES } from '@zntr/shared/calendar/lib/theme'
import { APP_SUBTITLE, APP_TITLE } from '@/lib/metadata'

// Instrument Sans carries the editorial voice: date headings, dialog titles,
// and the brand row. Inter stays on the working UI so dense controls remain
// neutral and legible at 13–14px.
const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  variable: '--font-heading',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
})

export const metadata: Metadata = {
  title: APP_TITLE,
  description: APP_SUBTITLE,
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: APP_TITLE,
    description: APP_SUBTITLE,
    url: '/',
  },
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn('font-sans', inter.variable, instrumentSans.variable)}
    >
      <body
        className={`${inter.className} ${instrumentSans.variable} antialiased`}
      >
        <ThemeProvider
          nonce={nonce}
          themes={[...AVAILABLE_THEMES]}
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SwrProvider>
            <PwaProvider />
            {children}
            <Toaster />
          </SwrProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
