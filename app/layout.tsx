import type { Metadata } from "next";
import "./globals.css";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://mondaybull.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  alternates: {
    canonical: "/",
  },
  title: "MondayBull — S&P 500 Sector Leaders & 14-Day Earnings Radar",
  description:
    "Disciplined Theta, Zero Landmines. S&P 500 sector leaders and upcoming 14-day earnings with IV vs HV, a 0–10 trade suitability score, live quotes and a CSP / covered call premium estimator.",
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

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-200 antialiased">{children}</body>
    </html>
  );
}
