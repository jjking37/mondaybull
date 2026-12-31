import type { Metadata } from "next";
import Script from "next/script";
import { AnalyticsListener } from "@/components/AnalyticsListener";
import { LanguageProvider } from "@/components/LanguageProvider";
import "./globals.css";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://mondaybull.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  alternates: {
    canonical: "/",
  },
  title: "MondayBull — S&P 500 Sector Leaders & 14-Day Earnings Radar",
  description:
    "Disciplined Theta, Zero Landmines. S&P 500 sector leaders, Earnings Implied Move vs. IV Crush, 0DTE Credit Spreads, AI & Memory, and Sector Rotation ratings updated every trading day at 8:00 AM EST.",
  keywords: [
    "MondayBull",
    "S&P 500 options",
    "Earnings Implied Move",
    "IV Crush",
    "0DTE Credit Spreads",
    "AI & Memory stocks",
    "Sector Rotation",
    "Cash-Secured Put",
    "Covered Call",
  ],
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "MondayBull — S&P 500 Sector Leaders & 14-Day Earnings Radar",
    description: "Disciplined Theta, Zero Landmines. IV vs HV, earnings landmines and a 0–10 options-seller score for ~50 S&P 500 stocks.",
    url: SITE,
    siteName: "MondayBull",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "MondayBull — Every Trading Day • 8:00 AM EST Update",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MondayBull — S&P 500 Sector Leaders & 14-Day Earnings Radar",
    description: "Disciplined Theta, Zero Landmines. Every Trading Day • 8:00 AM EST Update.",
    images: ["/og-image.png"],
  },
};

const GA_ID = (
  process.env.PUBLIC_GA_MEASUREMENT_ID ||
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
  ""
).trim();

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-200 antialiased">
        {GA_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',{transport_type:'beacon'});`}
            </Script>
          </>
        )}
        <AnalyticsListener />
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
