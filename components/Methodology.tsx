"use client";

import Image from "next/image";
import { trackEvent } from "@/lib/analytics";

export function Methodology({ faq }: { faq: { q: string; a: string }[] }) {
  const adClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;
  return (
    <>
      <section id="methodology" className="mx-auto mt-10 max-w-4xl px-4">
        <h2 className="text-xl font-bold text-white">Methodology</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          MondayBull tracks about 50 S&amp;P 500 stocks: the three largest companies in each of the 11 GICS sectors, plus every large S&amp;P 500 company
          reporting earnings in the next 14 calendar days (duplicates merged so each stock appears once). Each stock gets a transparent 0–10 score for
          selling options premium.
        </p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-900 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-3 py-2">Factor</th>
                <th className="px-3 py-2">Points</th>
                <th className="px-3 py-2">Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900 text-zinc-300">
              <tr>
                <td className="px-3 py-2 font-semibold">Volatility Edge</td>
                <td className="px-3 py-2 font-mono">0 – 4</td>
                <td className="px-3 py-2">IV/HV ≥ 1.30 → 4 · ≥ 1.15 → 3 · ≥ 1.00 → 2 · ≥ 0.90 → 1 · below → 0</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">Earnings Safety</td>
                <td className="px-3 py-2 font-mono">−3 / +3</td>
                <td className="px-3 py-2">More than 14 days away (or none) → +3 · within 0–14 days → −3 and total capped at 2</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">Trend &amp; Support</td>
                <td className="px-3 py-2 font-mono">0 – 3</td>
                <td className="px-3 py-2">+1 above 50-day SMA · +1 above 200-day SMA · +1 RSI(14) in 35–68 · falling knife (below 200-day SMA and RSI &lt; 35) → 0</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-3 space-y-1 text-sm text-zinc-400">
          <li>🟢 <b className="text-emerald-400">7–10 Suitable to Trade</b> — favorable volatility edge, no imminent earnings, stable structure.</li>
          <li>🟡 <b className="text-amber-300">3–6 Uncertain</b> — mixed signals; proceed with caution.</li>
          <li>🔴 <b className="text-rose-400">0–2 Not Recommended</b> — earnings landmine, poor volatility pricing or technical breakdown.</li>
        </ul>
      </section>

      <section id="faq" className="mx-auto mt-10 max-w-4xl px-4">
        <h2 className="text-xl font-bold text-white">FAQ</h2>
        <div className="mt-3 space-y-2">
          {faq.map((f) => (
            <details
              key={f.q}
              onToggle={(e) => {
                if (e.currentTarget.open) {
                  trackEvent("tool_use", {
                    tool_name: "methodology_faq",
                    action: "expand_faq",
                    source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
                  });
                }
              }}
              className="group rounded-xl border border-zinc-800 bg-zinc-900/40 p-3"
            >
              <summary className="cursor-pointer text-sm font-semibold text-zinc-100">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {adClient && (
        <aside aria-label="Sponsored" className="mx-auto mt-8 max-w-4xl px-4">
          <div className="max-h-[120px] overflow-hidden rounded-lg border border-zinc-800 p-2 text-center">
            <ins className="adsbygoogle block" style={{ display: "block", maxHeight: "100px" }} data-ad-client={adClient} data-ad-format="horizontal" data-full-width-responsive="true" />
          </div>
        </aside>
      )}

      <footer className="mt-10 border-t border-zinc-800 bg-zinc-950 py-8">
        <div className="mx-auto max-w-4xl px-4 text-xs leading-relaxed text-zinc-500">
          <div className="flex items-center gap-2.5">
            <Image
              src="/logo-mark.png"
              alt="MondayBull"
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-xl bg-zinc-950 object-contain ring-1 ring-zinc-800/80"
            />
            <p className="font-semibold text-zinc-300">
              MondayBull — <span className="text-emerald-400">Every Trading Day • 8:00 AM EST Update</span>
            </p>
          </div>
          <p className="mt-2">
            Disclaimer: Informational &amp; educational market data only; not investment, tax or financial advice. Options involve significant risk and are not
            suitable for all investors. Scores are rule-based screens, not recommendations. Data may be delayed, estimated or inaccurate; implied volatility
            may be a proxy where marked &quot;est.&quot;. Always verify with your broker before trading.
          </p>
        </div>
      </footer>
    </>
  );
}
