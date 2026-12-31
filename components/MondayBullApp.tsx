"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { trackEvent } from "@/lib/analytics";
import { scoreErPlay, type ErPlayResult } from "@/lib/erPlay";
import type { Band, LiveQuote, LiveSeries, MarketData, Stock } from "@/lib/types";
import { fetchLiveQuotes, fetchLiveSeries } from "@/lib/live";
import { PriceChart } from "./PriceChart";
import { Estimator } from "./Estimator";

type ScoreFilter = "all" | "green" | "yellow" | "red";

const BAND_STYLE: Record<Band, { pill: string; dot: string; label: string; text: string }> = {
  green: { pill: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40", dot: "bg-emerald-400", label: "Suitable to Trade", text: "text-emerald-400" },
  yellow: { pill: "bg-amber-400/15 text-amber-300 ring-amber-400/40", dot: "bg-amber-400", label: "Uncertain", text: "text-amber-300" },
  red: { pill: "bg-rose-500/15 text-rose-300 ring-rose-500/40", dot: "bg-rose-500", label: "Not Recommended", text: "text-rose-400" },
};

function ScorePill({ stock, big = false, compact = false }: { stock: Stock; big?: boolean; compact?: boolean }) {
  const s = BAND_STYLE[stock.band];
  return (
    <span className="group relative inline-block">
      <span
        tabIndex={0}
        className={`inline-flex cursor-help items-center gap-1 rounded-full font-mono font-bold ring-1 ${s.pill} ${
          big ? "px-4 py-1.5 text-2xl" : compact ? "px-2 py-0.5 text-xs" : "px-2.5 py-0.5 text-sm"
        }`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
        {stock.score}
        {!compact && <span className="text-[10px] font-medium opacity-60">/10</span>}
      </span>
      <span className="pointer-events-none invisible absolute right-0 top-full z-30 mt-2 w-72 rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-left text-xs opacity-0 shadow-2xl transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <span className={`mb-1.5 block font-bold ${s.text}`}>
          {s.label} · {stock.score}/10
        </span>
        {stock.breakdown.map((b) => (
          <span key={b.key} className="mb-1.5 block">
            <span className="flex justify-between font-semibold text-zinc-200">
              <span>{b.label}</span>
              <span className={`font-mono ${b.points < 0 ? "text-rose-400" : ""}`}>
                {b.points > 0 ? "+" : ""}
                {b.points}/{b.max}
              </span>
            </span>
            <span className="block text-zinc-400">{b.note}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

function ErPlayPill({ er }: { er: ErPlayResult }) {
  return (
    <span className="group relative inline-block">
      <span
        tabIndex={0}
        className={`inline-flex cursor-help items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ring-1 ${er.strategy.pillClass}`}
      >
        <span>{er.score}/10</span>
        <span className="opacity-50">·</span>
        <span className="font-sans text-[11px]">{er.strategy.shortLabel}</span>
      </span>
      <span className="pointer-events-none invisible absolute right-0 top-full z-30 mt-2 w-72 rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-left text-xs opacity-0 shadow-2xl transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <span className={`mb-1.5 block font-bold ${er.strategy.scoreColor}`}>
          {er.strategy.fullLabel} · {er.score}/10
        </span>
        {er.breakdown.map((b) => (
          <span key={b.key} className="mb-1.5 block">
            <span className="flex justify-between font-semibold text-zinc-200">
              <span>{b.label}</span>
              <span className="font-mono">
                +{b.points}/{b.max}
              </span>
            </span>
            <span className="block text-zinc-400">{b.note}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

function EarningsBadge({ stock, inline = false }: { stock: Stock; inline?: boolean }) {
  if (stock.daysToEarnings === null) return <span className="text-xs text-zinc-600">—</span>;
  const danger = stock.daysToEarnings <= 14;
  return (
    <span className={`inline-flex ${inline ? "items-center gap-2" : "flex-col items-start gap-0.5"}`}>
      <span
        title={`${stock.earningsDate}${stock.earningsTime ? " · " + stock.earningsTime : ""}`}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold ring-1 ${
          danger ? "bg-rose-500/15 text-rose-300 ring-rose-500/40" : "bg-zinc-800 text-zinc-400 ring-zinc-700"
        }`}
      >
        {danger && "⚠️"} {stock.daysToEarnings === 0 ? "Earnings today" : `Earnings in ${stock.daysToEarnings}d`}
      </span>
      {stock.avgEarningsMovePct !== null && (
        <span
          title={`Average absolute earnings-day move over the last ${stock.earningsMoveSamples} reported quarters`}
          className="whitespace-nowrap font-mono text-[10px] font-semibold text-orange-300/90"
        >
          Avg ±{stock.avgEarningsMovePct.toFixed(1)}%
        </span>
      )}
    </span>
  );
}

function LiveTag({ isLive }: { isLive: boolean }) {
  return isLive ? (
    <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase text-emerald-400/85">
      <span className="h-1 w-1 rounded-full bg-emerald-400" />
      live
    </span>
  ) : (
    <span className="text-[9px] uppercase text-zinc-600">snap</span>
  );
}

function WeeklyRadar() {
  const [open, setOpen] = useState(false);
  const endpoint = process.env.NEXT_PUBLIC_SIGNUP_ENDPOINT;
  return (
    <span className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="cursor-pointer rounded-full border border-amber-400/50 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
      >
        📬 Free Weekly Radar
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-left shadow-2xl">
          <div className="flex items-start justify-between">
            <div className="text-sm font-bold text-white">Weekly 7–10 score picks</div>
            <button onClick={() => setOpen(false)} aria-label="Close" className="cursor-pointer text-zinc-500 hover:text-zinc-200">
              ✕
            </button>
          </div>
          <p className="mt-1 text-xs text-zinc-400">One short email every Monday: the 🟢 Suitable names and the earnings landmines to dodge. Free, unsubscribe anytime.</p>
          <form
            method="POST"
            action={endpoint || undefined}
            target="_blank"
            onSubmit={(e) => {
              if (!endpoint) {
                e.preventDefault();
                return;
              }
              trackEvent("form_submit", {
                form_type: "weekly_radar_signup",
                source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
              });
            }}
            className="mt-2 flex gap-2"
          >
            <input
              type="email"
              name="email"
              required
              placeholder="you@email.com"
              aria-label="Email"
              className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-400"
            />
            <button type="submit" disabled={!endpoint} className="cursor-pointer rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-bold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50">
              Join
            </button>
          </form>
          {!endpoint && <p className="mt-2 text-[10px] text-zinc-500">Preview: connect an email provider by setting NEXT_PUBLIC_SIGNUP_ENDPOINT to enable signups.</p>}
        </div>
      )}
    </span>
  );
}

const fmtPct = (n: number, d = 2) => `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`;

export function MondayBullApp({ data }: { data: MarketData }) {
  const [filter, setFilter] = useState<ScoreFilter>("all");
  const [earningsMode, setEarningsMode] = useState<"er_play" | "dodge_risk">("er_play");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, LiveQuote>>({});
  const [liveAsOf, setLiveAsOf] = useState<number | null>(null);
  const [liveState, setLiveState] = useState<"loading" | "live" | "snapshot">("loading");

  const selectTicker = (ticker: string, section: string) => {
    setSelected(ticker);
    trackEvent("tool_use", {
      tool_name: "ticker_inspector",
      action: `select_${section}_${ticker}`,
      source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
    });
  };

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const id = setTimeout(() => {
      trackEvent("tool_use", {
        tool_name: "ticker_search",
        action: "search",
        source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
      });
    }, 600);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    let cancelled = false;
    const tickers = data.stocks.map((s) => s.ticker);
    const load = async () => {
      const res = await fetchLiveQuotes(tickers);
      if (cancelled) return;
      if (res) {
        setLive(res.quotes);
        setLiveAsOf(res.asOf);
        setLiveState("live");
      } else {
        setLiveState((s) => (s === "live" ? "live" : "snapshot"));
      }
    };
    load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [data.stocks]);

  const byTicker = useMemo(() => {
    const m = new Map<string, Stock>();
    for (const s of data.stocks) m.set(s.ticker, s);
    return m;
  }, [data.stocks]);

  const view = (s: Stock) => {
    const l = live[s.ticker];
    return l
      ? { price: l.price, changePct: l.changePct, isLive: true }
      : { price: s.price, changePct: s.changePct, isLive: false };
  };

  const needle = q.trim().toLowerCase();
  const matches = useCallback(
    (s: Stock) => {
      if (filter !== "all" && s.band !== filter) return false;
      if (needle && !(s.ticker.toLowerCase().includes(needle) || s.name.toLowerCase().includes(needle) || s.sector.toLowerCase().includes(needle))) {
        return false;
      }
      return true;
    },
    [filter, needle]
  );

  const counts = useMemo(
    () => ({
      all: data.stocks.length,
      green: data.stocks.filter((s) => s.band === "green").length,
      yellow: data.stocks.filter((s) => s.band === "yellow").length,
      red: data.stocks.filter((s) => s.band === "red").length,
    }),
    [data.stocks]
  );

  const topRatedGreen = useMemo(
    () => data.stocks.filter((s) => s.band === "green").slice(0, 3),
    [data.stocks]
  );

  const earnings7dStocks = useMemo(() => {
    const list = (data.earnings7d || [])
      .map((t) => byTicker.get(t))
      .filter((s): s is Stock => Boolean(s))
      .filter(matches);
    if (earningsMode === "er_play") {
      return [...list].sort(
        (a, b) =>
          scoreErPlay(b).score - scoreErPlay(a).score ||
          (a.daysToEarnings ?? 99) - (b.daysToEarnings ?? 99)
      );
    }
    return list;
  }, [data.earnings7d, byTicker, matches, earningsMode]);

  const moverStocks = useMemo(
    () =>
      (data.largeCapMovers || [])
        .map((t) => byTicker.get(t))
        .filter((s): s is Stock => Boolean(s))
        .filter(matches),
    [data.largeCapMovers, byTicker, matches]
  );

  const sel = selected ? byTicker.get(selected) ?? null : null;

  const filterPills: { key: ScoreFilter; label: string }[] = [
    { key: "all", label: `All (${counts.all})` },
    { key: "green", label: `🟢 Suitable 7–10 (${counts.green})` },
    { key: "yellow", label: `🟡 Uncertain 3–6 (${counts.yellow})` },
    { key: "red", label: `🔴 Avoid 0–2 (${counts.red})` },
  ];

  return (
    <div>
      {/* Market strip */}
      <div className="border-b border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 font-mono text-xs">
          <div className="flex gap-4">
            {Object.entries(data.benchmarks).map(([k, b]) => (
              <span key={k} className="text-zinc-400">
                <b className="text-zinc-300">{k}</b> {b.price.toFixed(2)}{" "}
                <span className={(k === "VIX" ? b.changePct <= 0 : b.changePct >= 0) ? "text-emerald-400" : "text-rose-400"}>{fmtPct(b.changePct)}</span>
              </span>
            ))}
          </div>
          <div className="flex items-center gap-3 text-zinc-500">
            <span className="flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveState === "live" ? "animate-pulse bg-emerald-400" : liveState === "loading" ? "bg-amber-400" : "bg-zinc-500"
                }`}
              />
              {liveState === "live"
                ? `Live quotes${liveAsOf ? ` · ${new Date(liveAsOf).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET` : ""}`
                : liveState === "loading"
                ? "Fetching live quotes…"
                : "Snapshot prices (live feed unavailable)"}
            </span>
            <span>Data snapshot: {data.generatedAtEt}</span>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="border-b border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950">
        <div className="mx-auto max-w-[1520px] px-4 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <Image
                src="/logo-mark.png"
                alt="MondayBull Logo"
                width={112}
                height={112}
                priority
                className="h-24 w-24 shrink-0 rounded-xl bg-zinc-950 object-contain ring-1 ring-zinc-800/80 sm:h-28 sm:w-28"
              />
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  Monday<span className="text-amber-400">Bull</span>
                </h1>
                <p className="text-sm font-semibold text-zinc-300 sm:text-base">
                  S&amp;P 500 Sector Leaders &amp; 14-Day Earnings Radar for Options Sellers
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="font-semibold tracking-wide text-emerald-400">
                    Every Trading Day • 8:00 AM EST Update
                  </span>
                  <span className="hidden text-zinc-600 sm:inline">|</span>
                  <span className="italic text-amber-300/80">Disciplined Theta, Zero Landmines.</span>
                </p>
              </div>
            </div>
            <WeeklyRadar />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1520px] px-4 py-4">
        {/* Global search & score filter bar */}
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {filterPills.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setFilter(t.key);
                trackEvent("tool_use", {
                  tool_name: "score_filter",
                  action: `filter_${t.key}`,
                  source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
                });
              }}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === t.key ? "bg-amber-400 text-zinc-950" : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {t.label}
            </button>
          ))}
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ticker, company, sector…"
            aria-label="Search"
            className="ml-auto w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-400 sm:w-64"
          />
        </div>

        {/* Master-Detail Grid */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="space-y-8 min-w-0">
            {/* SECTION 1: 11 GICS Sector Grid (+ 12th Top-Rated Card) */}
            <section aria-labelledby="sec-sectors">
              <div className="mb-3 flex items-baseline justify-between">
                <div>
                  <h2 id="sec-sectors" className="text-lg font-bold text-white">
                    1. GICS Sector Leaders (Top 3 per Sector)
                  </h2>
                  <p className="text-xs text-zinc-500">
                    33 mega-cap leaders across all 11 GICS sectors · click any ticker to inspect chart &amp; option calculator
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {(data.sectorLeaders || []).map((grp) => {
                  const sectorStocks = grp.tickers
                    .map((t) => byTicker.get(t))
                    .filter((s): s is Stock => Boolean(s))
                    .filter(matches);
                  return (
                    <div key={grp.slug} className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                      <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-900/70 px-3.5 py-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">{grp.name}</h3>
                        <span className="font-mono text-[10px] text-zinc-500">Top 3</span>
                      </div>
                      <div className="divide-y divide-zinc-900">
                        {sectorStocks.length === 0 ? (
                          <div className="px-3.5 py-4 text-center text-xs text-zinc-600">No matches</div>
                        ) : (
                          sectorStocks.map((s) => {
                            const v = view(s);
                            const isSel = selected === s.ticker;
                            return (
                              <button
                                key={s.ticker}
                                type="button"
                                onClick={() => selectTicker(s.ticker, "sector")}
                                aria-pressed={isSel}
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 border-l-[3px] px-3 py-2 text-left transition-colors ${
                                  isSel ? "border-amber-400 bg-zinc-800/90" : "border-transparent hover:bg-zinc-900"
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-sm font-bold text-zinc-100">{s.ticker}</span>
                                    {s.sectorRank && (
                                      <span className="rounded bg-zinc-800 px-1 text-[10px] font-mono text-zinc-400">#{s.sectorRank}</span>
                                    )}
                                    {s.daysToEarnings !== null && s.daysToEarnings <= 14 && (
                                      <span title={`Earnings in ${s.daysToEarnings}d`} className="text-[11px]">
                                        ⚠️
                                      </span>
                                    )}
                                  </div>
                                  <div className="truncate text-[11px] text-zinc-500 max-w-[115px]">{s.name}</div>
                                </div>

                                <div className="text-right font-mono">
                                  <div className="text-xs font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                                  <div className="flex items-center justify-end gap-1.5">
                                    <LiveTag isLive={v.isLive} />
                                    <span className={`text-[11px] ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                      {fmtPct(v.changePct)}
                                    </span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <div className="text-right font-mono">
                                    <div className="text-[10px] text-zinc-500">IV</div>
                                    <div className="text-xs font-semibold text-amber-300">{s.iv.toFixed(0)}%</div>
                                  </div>
                                  <ScorePill stock={s} compact />
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* 12th Card: Top-Rated Summary Card for a balanced 3x4 grid */}
                <div className="overflow-hidden rounded-xl border border-emerald-500/30 bg-zinc-950">
                  <div className="flex items-center justify-between border-b border-emerald-500/20 bg-emerald-500/10 px-3.5 py-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">🟢 Top Theta Picks</h3>
                    <span className="font-mono text-[10px] text-emerald-400/80">
                      {counts.green}G · {counts.yellow}Y · {counts.red}R
                    </span>
                  </div>
                  <div className="divide-y divide-zinc-900">
                    {topRatedGreen.map((s) => {
                      const v = view(s);
                      const isSel = selected === s.ticker;
                      return (
                        <button
                          key={s.ticker}
                          type="button"
                          onClick={() => selectTicker(s.ticker, "top_picks")}
                          aria-pressed={isSel}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 border-l-[3px] px-3 py-2 text-left transition-colors ${
                            isSel ? "border-amber-400 bg-zinc-800/90" : "border-transparent hover:bg-zinc-900"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-sm font-bold text-zinc-100">{s.ticker}</span>
                              <span className="rounded bg-zinc-800 px-1 text-[10px] text-zinc-400">{s.sector}</span>
                            </div>
                            <div className="truncate text-[11px] text-zinc-500 max-w-[125px]">{s.name}</div>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-xs font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                            <div className={`text-[11px] ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(v.changePct)}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="text-right font-mono">
                              <div className="text-[10px] text-zinc-500">IV</div>
                              <div className="text-xs font-semibold text-amber-300">{s.iv.toFixed(0)}%</div>
                            </div>
                            <ScorePill stock={s} compact />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 2: Next 7-Day Earnings Radar */}
            <section aria-labelledby="sec-earnings">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="sec-earnings" className="text-lg font-bold text-white">
                    2. Upcoming Earnings (Next 7 Days)
                  </h2>
                  <p className="text-xs text-zinc-500">
                    S&amp;P 500 constituents reporting within 7 calendar days · ranked by earnings volatility edge
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setEarningsMode("er_play");
                        trackEvent("tool_use", { tool_name: "earnings_mode_toggle", action: "er_play", source_page: "/" });
                      }}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        earningsMode === "er_play" ? "bg-amber-400 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      ER Play (博弈模式)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEarningsMode("dodge_risk");
                        trackEvent("tool_use", { tool_name: "earnings_mode_toggle", action: "dodge_risk", source_page: "/" });
                      }}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        earningsMode === "dodge_risk" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      Dodge Risk (避险模式)
                    </button>
                  </div>
                  <span className="font-mono text-xs text-zinc-500">{earnings7dStocks.length} tickers</span>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] border-collapse text-left text-sm">
                    <thead className="bg-zinc-900 text-[11px] uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">Ticker</th>
                        <th className="px-2 py-2 text-right">Price</th>
                        <th className="px-2 py-2">Earnings Countdown</th>
                        <th className="px-2 py-2 text-right">IV / HV30</th>
                        <th className="px-3 py-2 text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-900">
                      {earnings7dStocks.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-xs text-zinc-500">
                            No S&amp;P 500 earnings matching current filter in the next 7 days.
                          </td>
                        </tr>
                      ) : (
                        earnings7dStocks.map((s) => {
                          const v = view(s);
                          const isSel = selected === s.ticker;
                          return (
                            <tr
                              key={s.ticker}
                              onClick={() => selectTicker(s.ticker, "earnings7d")}
                              aria-selected={isSel}
                              className={`cursor-pointer transition-colors ${isSel ? "bg-zinc-800/90" : "hover:bg-zinc-900"}`}
                            >
                              <td className={`border-l-[3px] px-3 py-2 ${isSel ? "border-amber-400" : "border-transparent"}`}>
                                <div className="font-mono font-bold text-zinc-100">{s.ticker}</div>
                                <div className="truncate text-[11px] text-zinc-500 max-w-[180px]">{s.name} · {s.sector}</div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono">
                                <div className="font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                                <div className="flex items-center justify-end gap-1.5">
                                  <LiveTag isLive={v.isLive} />
                                  <span className={`text-xs ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(v.changePct)}</span>
                                </div>
                              </td>
                              <td className="px-2 py-2">
                                <EarningsBadge stock={s} inline />
                              </td>
                              <td className="px-2 py-2 text-right font-mono text-xs">
                                <span className="font-semibold text-amber-300">{s.iv.toFixed(0)}%</span>
                                <span className="text-zinc-600"> / </span>
                                <span className="text-sky-300">{s.hv.toFixed(0)}%</span>
                              </td>
                              <td className="px-3 py-2 text-right">
                                {earningsMode === "er_play" ? (
                                  <ErPlayPill er={scoreErPlay(s)} />
                                ) : (
                                  <ScorePill stock={s} />
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* SECTION 3: Previous Day Top Movers (Large Cap) */}
            <section aria-labelledby="sec-movers">
              <div className="mb-3 flex items-baseline justify-between">
                <div>
                  <h2 id="sec-movers" className="text-lg font-bold text-white">
                    3. Previous Day Top Movers (Large Cap)
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Top S&amp;P 500 / ≥$50B market-cap movers by absolute previous-session move — spot elevated IV after sharp swings
                  </p>
                </div>
                <span className="font-mono text-xs text-zinc-500">{moverStocks.length} tickers</span>
              </div>

              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead className="bg-zinc-900 text-[11px] uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">Ticker</th>
                        <th className="px-2 py-2 text-right">Live / Snap Price</th>
                        <th className="px-2 py-2 text-right">Prev Day %</th>
                        <th className="px-2 py-2 text-right">IV %</th>
                        <th className="px-2 py-2 text-right">IV–HV Spread</th>
                        <th className="px-3 py-2 text-right">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-900">
                      {moverStocks.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-xs text-zinc-500">
                            No large-cap movers match the active filter.
                          </td>
                        </tr>
                      ) : (
                        moverStocks.map((s) => {
                          const v = view(s);
                          const isSel = selected === s.ticker;
                          return (
                            <tr
                              key={s.ticker}
                              onClick={() => selectTicker(s.ticker, "movers")}
                              aria-selected={isSel}
                              className={`cursor-pointer transition-colors ${isSel ? "bg-zinc-800/90" : "hover:bg-zinc-900"}`}
                            >
                              <td className={`border-l-[3px] px-3 py-2 ${isSel ? "border-amber-400" : "border-transparent"}`}>
                                <div className="font-mono font-bold text-zinc-100">{s.ticker}</div>
                                <div className="truncate text-[11px] text-zinc-500 max-w-[190px]">{s.name} · {s.sector}</div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono">
                                <div className="font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                                <div className="flex items-center justify-end gap-1.5">
                                  <LiveTag isLive={v.isLive} />
                                  <span className={`text-[11px] ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(v.changePct)}</span>
                                </div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono">
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-xs font-bold ${
                                    s.prevDayChangePct >= 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
                                  }`}
                                >
                                  {fmtPct(s.prevDayChangePct)}
                                </span>
                              </td>
                              <td className="px-2 py-2 text-right font-mono text-amber-300">{s.iv.toFixed(0)}%</td>
                              <td className={`px-2 py-2 text-right font-mono text-xs ${s.ivHvSpread >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {s.ivHvSpread >= 0 ? "+" : ""}
                                {s.ivHvSpread.toFixed(1)} pts
                              </td>
                              <td className="px-3 py-2 text-right">
                                {earningsMode === "er_play" ? (
                                  <ErPlayPill er={scoreErPlay(s)} />
                                ) : (
                                  <ScorePill stock={s} />
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>

          {/* Sticky Right-Hand Detail & Calculator Panel */}
          {sel ? (
            <DetailPanel stock={sel} quote={live[sel.ticker]} liveAsOf={liveAsOf} onClose={() => setSelected(null)} />
          ) : (
            <aside className="hidden rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500 xl:sticky xl:top-3 xl:block xl:self-start">
              <div className="mb-2 text-4xl">👈</div>
              Pick any ticker from the Sector Grid, 7-Day Earnings, or Top Movers to inspect its live chart, IV/HV spread, score breakdown, and CSP / Covered Call estimator.
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailPanel({ stock: s, quote, liveAsOf, onClose }: { stock: Stock; quote?: LiveQuote; liveAsOf: number | null; onClose: () => void }) {
  const price = quote?.price ?? s.price;
  const chg = quote?.changePct ?? s.changePct;
  const [series, setSeries] = useState<{ sym: string; data: LiveSeries } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchLiveSeries(s.ticker).then((d) => {
      if (!cancelled && d) setSeries({ sym: s.ticker, data: d });
    });
    return () => {
      cancelled = true;
    };
  }, [s.ticker]);
  const intraday = series && series.sym === s.ticker ? series.data : s.intraday;

  const style = BAND_STYLE[s.band];
  const rangePos = s.high52 > s.low52 ? ((price - s.low52) / (s.high52 - s.low52)) * 100 : 50;
  const maxV = Math.max(s.iv, s.hv) * 1.15;

  return (
    <aside className="fixed inset-0 z-40 overflow-y-auto bg-zinc-950 p-4 pb-8 xl:sticky xl:top-3 xl:z-10 xl:max-h-[calc(100vh-1.5rem)] xl:self-start xl:rounded-xl xl:border xl:border-zinc-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2">
            <h2 className="font-mono text-2xl font-extrabold text-white">{s.ticker}</h2>
            <span className="text-sm text-zinc-400">{s.name}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
              {s.sector}
              {s.sectorRank ? ` · Top ${s.sectorRank}` : ""}
            </span>
            <EarningsBadge stock={s} />
          </div>
        </div>
        <button onClick={onClose} aria-label="Close" className="cursor-pointer rounded-md border border-zinc-800 px-2.5 py-1 text-sm text-zinc-400 hover:bg-zinc-900">
          ✕
        </button>
      </div>

      <div className="mt-3 flex items-end justify-between">
        <div className="font-mono">
          <span className="text-3xl font-extrabold text-white">${price.toFixed(2)}</span>{" "}
          <span className={`text-sm font-bold ${chg >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(chg)}</span>
          <div className="text-[10px] text-zinc-500">
            {quote ? (
              <span className="inline-flex items-center gap-1 text-emerald-400/90">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                LIVE{liveAsOf ? ` · ${new Date(liveAsOf).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET` : ""}
              </span>
            ) : (
              "Snapshot price (live feed unavailable)"
            )}
          </div>
        </div>
        <ScorePill stock={s} big />
      </div>
      <div className={`mt-1 text-right text-xs font-bold ${style.text}`}>{style.label}</div>

      <div className="mt-3">
        <PriceChart key={s.ticker} intraday={intraday} daily={s.daily} prevClose={quote?.prev ?? s.prevClose} />
      </div>

      <section className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-400">Implied vs Realized Volatility</h3>
        {[
          { label: "IV (ATM)", v: s.iv, color: "bg-amber-400", suffix: s.ivSource === "proxy" ? " est." : s.ivDte ? ` · ${s.ivDte}DTE` : "" },
          { label: "HV (30d)", v: s.hv, color: "bg-sky-400", suffix: "" },
        ].map((r) => (
          <div key={r.label} className="mb-1.5 flex items-center gap-2 text-xs">
            <span className="w-16 text-zinc-400">{r.label}</span>
            <div className="h-3 flex-1 rounded bg-zinc-800">
              <div className={`h-full rounded ${r.color}`} style={{ width: `${Math.min(100, (r.v / maxV) * 100)}%` }} />
            </div>
            <span className="w-24 text-right font-mono text-zinc-200">
              {r.v.toFixed(1)}%<span className="text-[10px] text-zinc-500">{r.suffix}</span>
            </span>
          </div>
        ))}
        <div className="mt-1 flex justify-between font-mono text-xs">
          <span className="text-zinc-400">IV – HV spread</span>
          <span className={s.ivHvSpread >= 0 ? "text-emerald-400" : "text-rose-400"}>
            {s.ivHvSpread >= 0 ? "+" : ""}
            {s.ivHvSpread.toFixed(1)} pts · ×{s.ivHvRatio.toFixed(2)}
          </span>
        </div>
      </section>

      <section className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-400">Why {s.score}/10?</h3>
        {s.breakdown.map((b) => (
          <div key={b.key} className="mb-2 last:mb-0">
            <div className="flex justify-between text-xs font-semibold text-zinc-200">
              <span>{b.label}</span>
              <span className={`font-mono ${b.points < 0 ? "text-rose-400" : "text-zinc-300"}`}>
                {b.points > 0 ? "+" : ""}
                {b.points} / {b.max}
              </span>
            </div>
            <div className="text-[11px] text-zinc-500">{b.note}</div>
          </div>
        ))}
      </section>

      <section className="mt-3 grid grid-cols-3 gap-2 text-center font-mono text-xs">
        {[
          ["RSI(14)", s.rsi !== null ? s.rsi.toFixed(0) : "—"],
          ["SMA50", s.sma50 !== null ? `$${s.sma50.toFixed(0)}` : "—"],
          ["SMA200", s.sma200 !== null ? `$${s.sma200.toFixed(0)}` : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-zinc-900 px-2 py-1.5">
            <div className="text-[10px] uppercase text-zinc-500">{k}</div>
            <div className="font-bold text-zinc-100">{v}</div>
          </div>
        ))}
      </section>
      <div className="mt-2">
        <div className="flex justify-between font-mono text-[10px] text-zinc-500">
          <span>52w ${s.low52.toFixed(0)}</span>
          <span>${s.high52.toFixed(0)}</span>
        </div>
        <div className="relative h-1.5 rounded-full bg-zinc-800">
          <div className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded bg-amber-400" style={{ left: `${Math.max(0, Math.min(100, rangePos))}%` }} />
        </div>
      </div>

      <div className="mt-3 pb-8">
        <Estimator key={s.ticker} stock={s} price={price} />
      </div>
    </aside>
  );
}
