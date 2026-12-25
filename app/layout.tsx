import type { Metadata, Viewport } from "next"
import { Fraunces, Nunito_Sans } from "next/font/google"

import "./globals.css"

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
})

const nunito = Nunito_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
})

export const metadata: Metadata = {
  title: "Periods",
  description:
    "Track your menstrual cycle and get fertile-day and ovulation reminders.",
  applicationName: "Periods",
  appleWebApp: {
    capable: true,
    title: "Periods",
    statusBarStyle: "default",
  },
  robots: {
    index: false,
    follow: false,
  },
  referrer: "strict-origin-when-cross-origin",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#b5446e",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${fraunces.variable} ${nunito.variable}`}>
      <body style={{ fontFamily: "var(--font-sans), sans-serif" }}>
        {children}
      </body>
    </html>
  )
}
