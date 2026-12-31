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

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
})

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  variable: '--font-instrument-sans',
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
      className={cn('font-sans', inter.variable)}
    >
      <body
        className={`${inter.className} ${inter.variable} ${instrumentSans.variable} antialiased`}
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
