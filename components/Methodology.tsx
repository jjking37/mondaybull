"use client";

import Image from "next/image";
import { trackEvent } from "@/lib/analytics";
import { useLanguage } from "./LanguageProvider";
import { FAQ_ITEMS, t } from "@/lib/i18n";

export function Methodology() {
  const { locale } = useLanguage();
  const copy = t(locale);
  const faq = FAQ_ITEMS[locale];
  const adClient = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;

  return (
    <>
      <section id="methodology" className="mx-auto mt-10 max-w-4xl px-4 scroll-mt-16">
        <h2 className="text-xl font-bold text-white">{copy.methodologyTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">{copy.methodologyIntro}</p>
        <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-900 text-xs uppercase text-zinc-500">
              <tr>
                <th className="px-3 py-2">{copy.colFactor}</th>
                <th className="px-3 py-2">{copy.colPoints}</th>
                <th className="px-3 py-2">{copy.colRule}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900 text-zinc-300">
              <tr>
                <td className="px-3 py-2 font-semibold">{copy.factorVol}</td>
                <td className="px-3 py-2 font-mono">0.0 – 4.0</td>
                <td className="px-3 py-2">{copy.ruleVol}</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">{copy.factorEarn}</td>
                <td className="px-3 py-2 font-mono">0.0 – 3.0</td>
                <td className="px-3 py-2">{copy.ruleEarn}</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold">{copy.factorTrend}</td>
                <td className="px-3 py-2 font-mono">0.0 – 3.0</td>
                <td className="px-3 py-2">{copy.ruleTrend}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ul className="mt-3 space-y-1 text-sm text-zinc-400">
          <li>🟢 <b className="text-emerald-400">{copy.bandGreenDesc.split(" — ")[0]}</b> — {copy.bandGreenDesc.split(" — ")[1]}</li>
          <li>🟡 <b className="text-amber-300">{copy.bandYellowDesc.split(" — ")[0]}</b> — {copy.bandYellowDesc.split(" — ")[1]}</li>
          <li>🔴 <b className="text-rose-400">{copy.bandRedDesc.split(" — ")[0]}</b> — {copy.bandRedDesc.split(" — ")[1]}</li>
        </ul>
      </section>

      <section id="faq" className="mx-auto mt-10 max-w-4xl px-4">
        <h2 className="text-xl font-bold text-white">{copy.faqTitle}</h2>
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
          <div className="flex items-center gap-3">
            <Image
              src="/logo-mark.png"
              alt="MondayBull"
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 rounded-xl bg-zinc-950 object-contain ring-1 ring-zinc-800/80"
            />
            <p className="font-semibold text-zinc-300">
              MondayBull — <span className="text-emerald-400">{copy.updateSchedule}</span>
            </p>
          </div>
          <p className="mt-2">{copy.disclaimer}</p>
        </div>
      </footer>
    </>
  );
}
