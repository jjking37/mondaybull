"use client";

import { useMemo, useState } from "react";
import { blackScholes } from "@/lib/bs";
import { trackEvent } from "@/lib/analytics";
import { useLanguage } from "./LanguageProvider";
import { t } from "@/lib/i18n";
import type { Stock } from "@/lib/types";

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-lg bg-zinc-900 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</div>
      <div className={`font-mono text-sm font-bold ${accent ?? "text-zinc-100"}`}>{value}</div>
    </div>
  );
}

export function Estimator({ stock, price }: { stock: Stock; price: number }) {
  const { locale } = useLanguage();
  const copy = t(locale);
  const [mode, setMode] = useState<"CSP" | "CC">("CSP");
  const [offset, setOffset] = useState(-5); // % from spot
  const [dte, setDte] = useState(30);
  const [iv, setIv] = useState(Math.round(stock.iv));

  const switchMode = (m: "CSP" | "CC") => {
    setMode(m);
    setOffset(m === "CSP" ? -5 : 5);
    trackEvent("tool_use", {
      tool_name: "premium_estimator",
      action: `mode_${m}`,
      source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
    });
  };

  const out = useMemo(() => {
    const strike = price * (1 + offset / 100);
    const bs = blackScholes(mode === "CSP" ? "put" : "call", price, strike, dte, iv);
    const perContract = bs.price * 100;
    const capital = mode === "CSP" ? strike * 100 : price * 100;
    const roc = capital > 0 ? (perContract / capital) * 100 : 0;
    const annual = roc * (365 / dte);
    const breakeven = mode === "CSP" ? strike - bs.price : price - bs.price;
    return { strike, prem: bs.price, perContract, capital, roc, annual, breakeven, probOtm: bs.probOtm };
  }, [mode, offset, dte, iv, price]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-zinc-100">🐂 {copy.estTitle}</h3>
        <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-xs font-semibold">
          {(["CSP", "CC"] as const).map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              className={`cursor-pointer rounded px-2.5 py-1 ${mode === m ? "bg-amber-400 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"}`}
            >
              {m === "CSP" ? copy.cspMode : copy.ccMode}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-zinc-400">
          <span className="block whitespace-nowrap">
            {copy.strikeLabel}{" "}
            <span className="font-mono text-zinc-200">
              ${out.strike.toFixed(0)} ({offset > 0 ? "+" : ""}
              {offset}%)
            </span>
          </span>
          <input
            type="range"
            min={-20}
            max={20}
            step={1}
            value={offset}
            onChange={(e) => setOffset(+e.target.value)}
            onPointerUp={() => trackEvent("tool_use", { tool_name: "premium_estimator", action: "adjust_strike", source_page: "/" })}
            onKeyUp={() => trackEvent("tool_use", { tool_name: "premium_estimator", action: "adjust_strike", source_page: "/" })}
            className="mt-1 w-full accent-amber-400"
          />
        </label>
        <label className="text-xs text-zinc-400">
          <span className="block whitespace-nowrap">
            {copy.dteLabel} <span className="font-mono text-zinc-200">{dte}{copy.daysUnit}</span>
          </span>
          <input
            type="range"
            min={7}
            max={60}
            step={1}
            value={dte}
            onChange={(e) => setDte(+e.target.value)}
            onPointerUp={() => trackEvent("tool_use", { tool_name: "premium_estimator", action: "adjust_dte", source_page: "/" })}
            onKeyUp={() => trackEvent("tool_use", { tool_name: "premium_estimator", action: "adjust_dte", source_page: "/" })}
            className="mt-1 w-full accent-amber-400"
          />
        </label>
        <label className="text-xs text-zinc-400">
          <span className="block whitespace-nowrap">
            {copy.ivLabel} <span className="font-mono text-zinc-200">{iv}%</span>
          </span>
          <input
            type="range"
            min={10}
            max={150}
            step={1}
            value={iv}
            onChange={(e) => setIv(+e.target.value)}
            onPointerUp={() => trackEvent("tool_use", { tool_name: "premium_estimator", action: "adjust_iv", source_page: "/" })}
            onKeyUp={() => trackEvent("tool_use", { tool_name: "premium_estimator", action: "adjust_iv", source_page: "/" })}
            className="mt-1 w-full accent-amber-400"
          />
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label={copy.premShare} value={`$${out.prem.toFixed(2)}`} accent="text-emerald-400" />
        <Stat label={copy.perContract} value={`$${out.perContract.toFixed(0)}`} accent="text-emerald-400" />
        <Stat label={mode === "CSP" ? copy.collateral : copy.stockValue} value={`$${out.capital.toLocaleString("en-US", { maximumFractionDigits: 0 })}`} />
        <Stat label={copy.returnPeriod} value={`${out.roc.toFixed(2)}%`} />
        <Stat label={copy.annualizedRoc} value={`${out.annual.toFixed(1)}%`} accent="text-amber-300" />
        <Stat label={copy.breakeven} value={`$${out.breakeven.toFixed(2)}`} />
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
        ~{(out.probOtm * 100).toFixed(0)}% {copy.estFootnote}
      </p>
      <a
        href={process.env.NEXT_PUBLIC_AFFILIATE_URL || "https://www.google.com/search?q=compare+options+trading+commissions"}
        target="_blank"
        rel="sponsored nofollow noopener noreferrer"
        className="mt-3 flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs font-semibold text-amber-300 hover:border-amber-400/50 hover:bg-zinc-900"
      >
        <span>{copy.affiliateCta}</span>
        <span className="text-[10px] font-normal uppercase tracking-wide text-zinc-600">{copy.adLabel}</span>
      </a>
    </div>
  );
}
