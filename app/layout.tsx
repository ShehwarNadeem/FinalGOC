import { ClerkProvider } from '@clerk/nextjs'
import './globals.css'

import './fuzion.css'
import './appearance.css'
import './lobby.css'
import { AppearanceProvider } from '@/components/appearance'
import { ThemeProvider } from '@/components/providers/theme-provider'
import { cn } from '@/lib/utils'
import type { Metadata } from 'next'
import { Open_Sans, Space_Grotesk } from 'next/font/google'
import { ReactNode } from 'react'

const openSans = Open_Sans({ subsets: ['latin'] })
const display = Space_Grotesk({ subsets: ['latin'], variable: '--display' })

export const metadata: Metadata = {
  title: 'FuZion',
  manifest: '/site.webmanifest',
  icons: { icon: { url: '/fuzion.svg', type: 'image/svg+xml', sizes: 'any' } },
  description:
    'Message friends, call and share your screen, or start a community on FuZion.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <body
          className={cn(
            display.variable,
            openSans.className,
            'bg-white dark:bg-[#313338]',
          )}
        >
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            enableSystem
            storageKey="fuzion-theme"
          >
            <AppearanceProvider>{children}</AppearanceProvider>
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
