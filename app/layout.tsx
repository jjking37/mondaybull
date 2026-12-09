import type { Metadata } from "next";
import "./globals.css";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://moneymilker.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "MoneyMilker — S&P 500 Cash Cows & 14-Day Earnings Radar",
  description:
    "Milk Theta, Dodge Landmines. S&P 500 sector leaders and upcoming 14-day earnings with IV vs HV, a 0–10 trade suitability score, live quotes and a CSP / covered call premium estimator.",
  openGraph: {
    title: "MoneyMilker — S&P 500 Cash Cows & 14-Day Earnings Radar",
    description: "Milk Theta, Dodge Landmines. IV vs HV, earnings landmines and a 0–10 options-seller score for ~50 S&P 500 stocks.",
    url: SITE,
    siteName: "MoneyMilker",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-200 antialiased">{children}</body>
    </html>
  );
}
