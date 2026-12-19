import { ClerkProvider } from '@clerk/nextjs'
import './globals.css'

import './fuzion.css'
import './appearance.css'
import './lobby.css'
import './platform.css'
import './workspace.css'
import './studio.css'
import './communication.css'
import './permissions.css'
import './call.css'
import { authStyle } from '@/lib/auth-style'
import { InstallProvider } from '@/components/install'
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
  applicationName: 'FuZion',
  themeColor: '#101222',
  appleWebApp: { capable: true, title: 'FuZion', statusBarStyle: 'default' },
  other: { 'mobile-web-app-capable': 'yes' },
  manifest: '/site.webmanifest',
  icons: { icon: { url: '/fuzion.svg', type: 'image/svg+xml', sizes: 'any' } },
  description:
    'Message friends, call and share your screen, or start a community on FuZion.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider appearance={authStyle}>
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
            <InstallProvider>
              <AppearanceProvider>{children}</AppearanceProvider>
            </InstallProvider>
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  )
}
