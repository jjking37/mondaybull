"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { trackEvent } from "@/lib/analytics";
import {
  estimateImpliedMovePct,
  formatEarningsTiming,
  scoreErPlay,
  type ErPlayResult,
} from "@/lib/erPlay";
import { sectorLabel, t, type Locale } from "@/lib/i18n";
import { useLanguage } from "./LanguageProvider";
import type { Band, LiveQuote, LiveSeries, MarketData, ScoreHistoryPoint, Stock } from "@/lib/types";
import { fetchLiveQuotes, fetchLiveSeries } from "@/lib/live";
import { PriceChart } from "./PriceChart";
import { ScoreHistoryChart } from "./ScoreHistoryChart";
import { Estimator } from "./Estimator";
import { TopNavBar, type NavSectionKey } from "./TopNavBar";

type ScoreFilter = "all" | "green" | "yellow" | "red";
type EarningsSort = "score" | "soonest" | "avg_move" | "iv_hv";

const WATCHLIST_KEY = "mondaybull_watchlist";

const BAND_STYLE: Record<Band, { pill: string; dot: string; labelEn: string; labelZh: string; text: string }> = {
  green: { pill: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40", dot: "bg-emerald-400", labelEn: "Favorable Setup", labelZh: "优选结构", text: "text-emerald-400" },
  yellow: { pill: "bg-amber-400/15 text-amber-300 ring-amber-400/40", dot: "bg-amber-400", labelEn: "Mixed Setup", labelZh: "信号中性", text: "text-amber-300" },
  red: { pill: "bg-rose-500/15 text-rose-300 ring-rose-500/40", dot: "bg-rose-500", labelEn: "High Risk", labelZh: "高风险", text: "text-rose-400" },
};

type MarketSession = "live" | "pre" | "after" | "closed";

function getMarketSession(): MarketSession {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    }).formatToParts(new Date());
    const wd = parts.find((p) => p.type === "weekday")?.value ?? "";
    const hr = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const min = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    if (wd === "Sat" || wd === "Sun") return "closed";
    const mins = hr * 60 + min;
    if (mins >= 570 && mins < 960) return "live"; // 09:30 - 16:00 ET
    if (mins >= 240 && mins < 570) return "pre"; // 04:00 - 09:30 ET
    if (mins >= 960 && mins < 1200) return "after"; // 16:00 - 20:00 ET
    return "closed";
  } catch {
    return "closed";
  }
}

function ScorePill({ stock, locale, big = false, compact = false }: { stock: Stock; locale: Locale; big?: boolean; compact?: boolean }) {
  const s = BAND_STYLE[stock.band];
  const label = locale === "zh" ? s.labelZh : s.labelEn;
  return (
    <span className="group relative inline-block">
      <span
        tabIndex={0}
        className={`inline-flex cursor-help items-center gap-1 rounded-full font-mono font-bold ring-1 ${s.pill} ${
          big ? "px-4 py-1.5 text-2xl" : compact ? "px-2 py-0.5 text-xs" : "px-2.5 py-0.5 text-sm"
        }`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
        {stock.score.toFixed(1)}
        {!compact && <span className="text-[10px] font-medium opacity-60">/10</span>}
      </span>
      <span className="pointer-events-none invisible absolute right-0 top-full z-30 mt-2 w-72 rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-left text-xs opacity-0 shadow-2xl transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <span className={`mb-1.5 block font-bold ${s.text}`}>
          {label} · {stock.score.toFixed(1)}/10
        </span>
        {stock.breakdown.map((b) => {
          const isNeg = b.points < 0;
          return (
            <span key={b.key} className={`mb-1.5 block ${isNeg ? "border-l-2 border-rose-500/60 pl-2" : ""}`}>
              <span className={`flex justify-between font-semibold ${isNeg ? "text-rose-300" : "text-zinc-200"}`}>
                <span>{b.label}</span>
                <span className={`font-mono ${isNeg ? "text-rose-400" : ""}`}>
                  {b.points > 0 ? "+" : ""}
                  {b.points.toFixed(1)}
                  {b.max > 0 ? `/${b.max}` : ""}
                </span>
              </span>
              <span className="block text-zinc-400">{b.note}</span>
            </span>
          );
        })}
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
        <span>{er.score.toFixed(1)}/10</span>
        <span className="opacity-50">·</span>
        <span className="font-sans text-[11px]">{er.strategy.shortLabel}</span>
      </span>
      <span className="pointer-events-none invisible absolute right-0 top-full z-30 mt-2 w-72 rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-left text-xs opacity-0 shadow-2xl transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <span className={`mb-1.5 block font-bold ${er.strategy.scoreColor}`}>
          {er.strategy.fullLabel} · {er.score.toFixed(1)}/10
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

function EarningsBadge({ stock, locale, showImplied = false }: { stock: Stock; locale: Locale; showImplied?: boolean }) {
  const copy = t(locale);
  if (stock.daysToEarnings === null) return <span className="text-xs text-zinc-600">—</span>;
  const danger = stock.daysToEarnings <= 14;
  const timing = formatEarningsTiming(stock.earningsTime);
  const impliedEst = estimateImpliedMovePct(stock.iv);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span
          title={`${stock.earningsDate}${stock.earningsTime ? " · " + stock.earningsTime : ""}`}
          className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold ring-1 ${
            danger ? "bg-rose-500/15 text-rose-300 ring-rose-500/40" : "bg-zinc-800 text-zinc-400 ring-zinc-700"
          }`}
        >
          {danger && "⚠️"}{" "}
          {stock.daysToEarnings === 0
            ? copy.earningsToday
            : `${copy.earningsIn} ${stock.daysToEarnings}${copy.daysUnit}`}
        </span>
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
            timing === "BMO"
              ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
              : timing === "AMC"
              ? "bg-purple-500/15 text-purple-300 ring-1 ring-purple-500/30"
              : "bg-zinc-800 text-zinc-400"
          }`}
        >
          {timing}
        </span>
      </span>

      {(stock.avgEarningsMovePct !== null || showImplied) && (
        <span
          title={
            stock.avgEarningsMovePct !== null
              ? `Avg Move (±${stock.avgEarningsMovePct.toFixed(1)}% over ${stock.earningsMoveSamples} quarters) vs Est. 1D Implied Move (±${impliedEst.toFixed(1)}%)`
              : `Est. 1D Implied Move (±${impliedEst.toFixed(1)}%)`
          }
          className="flex flex-wrap items-center gap-x-2 font-mono text-[10px]"
        >
          {stock.avgEarningsMovePct !== null && (
            <span className="font-semibold text-orange-300/90">
              {copy.avgLabel} ±{stock.avgEarningsMovePct.toFixed(1)}%
            </span>
          )}
          {showImplied && (
            <span className="text-zinc-400">
              {copy.estImpliedLabel} ±{impliedEst.toFixed(1)}%
            </span>
          )}
        </span>
      )}
    </span>
  );
}

function StarToggle({
  ticker,
  active,
  locale,
  onToggle,
}: {
  ticker: string;
  active: boolean;
  locale: Locale;
  onToggle: (ticker: string) => void;
}) {
  const copy = t(locale);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(ticker);
      }}
      aria-label={active ? copy.removeFromWatchlist : copy.addToWatchlist}
      title={active ? copy.removeFromWatchlist : copy.addToWatchlist}
      className={`cursor-pointer rounded px-1 text-sm leading-none transition-colors ${
        active ? "text-amber-400 hover:text-amber-300" : "text-zinc-600 hover:text-zinc-300"
      }`}
    >
      {active ? "★" : "☆"}
    </button>
  );
}

function WeeklyRadar({ locale }: { locale: Locale }) {
  const copy = t(locale);
  const [open, setOpen] = useState(false);
  const endpoint = process.env.NEXT_PUBLIC_SIGNUP_ENDPOINT;
  return (
    <span className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="cursor-pointer rounded-full border border-amber-400/50 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
      >
        📬 {copy.weeklyRadarBtn}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-left shadow-2xl">
          <div className="flex items-start justify-between">
            <div className="text-sm font-bold text-white">{copy.weeklyRadarTitle}</div>
            <button onClick={() => setOpen(false)} aria-label="Close" className="cursor-pointer text-zinc-500 hover:text-zinc-200">
              ✕
            </button>
          </div>
          <p className="mt-1 text-xs text-zinc-400">{copy.weeklyRadarDesc}</p>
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
              placeholder={copy.emailPlaceholder}
              aria-label="Email"
              className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-400"
            />
            <button type="submit" disabled={!endpoint} className="cursor-pointer rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-bold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50">
              {copy.joinBtn}
            </button>
          </form>
          {!endpoint && <p className="mt-2 text-[10px] text-zinc-500">{copy.signupPreviewNote}</p>}
        </div>
      )}
    </span>
  );
}

const fmtPct = (n: number, d = 2) => `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`;

export function MondayBullApp({ data }: { data: MarketData }) {
  const { locale, toggleLocale } = useLanguage();
  const copy = t(locale);

  const [filter, setFilter] = useState<ScoreFilter>("all");
  const [showAllSectors, setShowAllSectors] = useState(false);
  const [earningsMode, setEarningsMode] = useState<"er_play" | "dodge_risk">("er_play");
  const [earningsSort, setEarningsSort] = useState<EarningsSort>("score");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [live, setLive] = useState<Record<string, LiveQuote>>({});
  const [liveAsOf, setLiveAsOf] = useState<number | null>(null);
  const [liveState, setLiveState] = useState<"loading" | "live" | "snapshot">("loading");
  const [session, setSession] = useState<MarketSession>("closed");
  const [scoreHistory, setScoreHistory] = useState<Record<string, ScoreHistoryPoint[]>>({});

  useEffect(() => {
    queueMicrotask(() => setSession(getMarketSession()));
    const id = setInterval(() => setSession(getMarketSession()), 60000);
    return () => clearInterval(id);
  }, []);

  // Default-select highest-scoring Hot Pick on desktop (>= 1280px) and load saved watchlist
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(WATCHLIST_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          queueMicrotask(() => setWatchlist(parsed.filter((x): x is string => typeof x === "string")));
        }
      }
    } catch {
      // ignore
    }

    if (typeof window !== "undefined" && window.innerWidth >= 1280) {
      const topHot =
        [...(data.hotPicks || [])].sort((a, b) => b.score - a.score)[0]?.ticker ??
        data.stocks[0]?.ticker ??
        null;
      if (topHot) {
        queueMicrotask(() => setSelected((prev) => prev ?? topHot));
      }
    }
  }, [data.hotPicks, data.stocks]);

  const toggleWatchlist = useCallback((ticker: string) => {
    setWatchlist((prev) => {
      const exists = prev.includes(ticker);
      const next = exists ? prev.filter((tkr) => tkr !== ticker) : [ticker, ...prev];
      try {
        window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      trackEvent("tool_use", {
        tool_name: "watchlist",
        action: exists ? `remove_${ticker}` : `add_${ticker}`,
        source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
      });
      return next;
    });
  }, []);

  useEffect(() => {
    fetch("/data/score-history.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && typeof j === "object") setScoreHistory(j);
      })
      .catch(() => {});
  }, []);

  const selectTicker = (ticker: string, section: string) => {
    setSelected(ticker);
    trackEvent("tool_use", {
      tool_name: "ticker_inspector",
      action: `select_${section}_${ticker}`,
      source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
    });
  };

  const handleJumpSection = (sectionId: string, key: NavSectionKey) => {
    if ((key === "score_history" || key === "estimator") && !selected) {
      const fallback = data.hotPicks?.[0]?.ticker ?? data.stocks[0]?.ticker ?? null;
      if (fallback) {
        setSelected(fallback);
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
        return;
      }
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  const watchlistSet = useMemo(() => new Set(watchlist), [watchlist]);
  const watchlistStocks = useMemo(
    () => watchlist.map((tkr) => byTicker.get(tkr)).filter((s): s is Stock => Boolean(s)),
    [watchlist, byTicker]
  );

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
      if (
        needle &&
        !(
          s.ticker.toLowerCase().includes(needle) ||
          s.name.toLowerCase().includes(needle) ||
          s.sector.toLowerCase().includes(needle) ||
          sectorLabel(s.sectorSlug, s.sector, "zh").toLowerCase().includes(needle)
        )
      ) {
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

  const visibleSectors = useMemo(() => {
    const allSecs = data.sectorLeaders || [];
    if (showAllSectors || filter !== "all" || needle.length > 0) return allSecs;
    return allSecs.slice(0, 6);
  }, [data.sectorLeaders, showAllSectors, filter, needle]);

  const earnings7dStocks = useMemo(() => {
    const list = (data.earnings7d || [])
      .map((tkr) => byTicker.get(tkr))
      .filter((s): s is Stock => Boolean(s))
      .filter(matches);

    return [...list].sort((a, b) => {
      if (earningsSort === "soonest") {
        return (a.daysToEarnings ?? 99) - (b.daysToEarnings ?? 99) || b.score - a.score;
      }
      if (earningsSort === "avg_move") {
        return (b.avgEarningsMovePct ?? 0) - (a.avgEarningsMovePct ?? 0);
      }
      if (earningsSort === "iv_hv") {
        return b.ivHvRatio - a.ivHvRatio;
      }
      if (earningsMode === "er_play") {
        return (
          scoreErPlay(b, locale).score - scoreErPlay(a, locale).score ||
          (a.daysToEarnings ?? 99) - (b.daysToEarnings ?? 99)
        );
      }
      return b.score - a.score || (a.daysToEarnings ?? 99) - (b.daysToEarnings ?? 99);
    });
  }, [data.earnings7d, byTicker, matches, earningsMode, earningsSort, locale]);

  const moverStocks = useMemo(
    () =>
      (data.largeCapMovers || [])
        .map((tkr) => byTicker.get(tkr))
        .filter((s): s is Stock => Boolean(s))
        .filter(matches),
    [data.largeCapMovers, byTicker, matches]
  );

  const sel = selected ? byTicker.get(selected) ?? null : null;

  const filterPills: { key: ScoreFilter; label: string }[] = [
    { key: "all", label: `${copy.filterAll} (${counts.all})` },
    { key: "green", label: `🟢 ${copy.filterGreen} (${counts.green})` },
    { key: "yellow", label: `🟡 ${copy.filterYellow} (${counts.yellow})` },
    { key: "red", label: `🔴 ${copy.filterRed} (${counts.red})` },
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
              {(() => {
                const dotClass =
                  liveState === "loading"
                    ? "bg-amber-400"
                    : session === "live" && liveState === "live"
                    ? "animate-pulse bg-emerald-400"
                    : session === "pre" || session === "after"
                    ? "bg-amber-400"
                    : "bg-zinc-500";
                const textLabel =
                  liveState === "loading"
                    ? copy.fetchingLive
                    : session === "live" && liveState === "live"
                    ? `${copy.sessionLive}${liveAsOf ? ` · ${new Date(liveAsOf).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET` : ""}`
                    : session === "pre"
                    ? copy.sessionPre
                    : session === "after"
                    ? copy.sessionAfter
                    : copy.sessionClosed;
                return (
                  <>
                    <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    <span>{textLabel}</span>
                  </>
                );
              })()}
            </span>
            <span>{copy.snapshotLabel}: {data.generatedAtEt}</span>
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
                <p className="text-sm font-semibold text-zinc-300 sm:text-base">{copy.brandSubtitle}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="font-semibold tracking-wide text-emerald-400">{copy.updateSchedule}</span>
                  <span className="hidden text-zinc-600 sm:inline">|</span>
                  <span className="italic text-amber-300/80">{copy.tagline}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <WeeklyRadar locale={locale} />
              <button
                type="button"
                onClick={() => {
                  const next = locale === "en" ? "zh" : "en";
                  toggleLocale();
                  trackEvent("tool_use", { tool_name: "language_toggle", action: next, source_page: "/" });
                }}
                aria-label="Toggle language"
                className="cursor-pointer rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs font-semibold text-zinc-300 hover:border-zinc-500 hover:text-white"
              >
                <span className={locale === "en" ? "font-bold text-amber-400" : "text-zinc-500"}>EN</span>
                <span className="mx-1 text-zinc-600">/</span>
                <span className={locale === "zh" ? "font-bold text-amber-400" : "text-zinc-500"}>中文</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Sticky Top Navigation Tab Bar + Integrated Search */}
      <TopNavBar
        locale={locale}
        hotPickCount={(data.hotPicks || []).length}
        watchlistCount={watchlistStocks.length}
        earningsCount={(data.earnings7d || []).length}
        searchQuery={q}
        onSearchChange={setQ}
        onJumpSection={handleJumpSection}
      />

      <div className="mx-auto max-w-[1520px] px-4 py-5">
        {/* Master-Detail Grid */}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="min-w-0 space-y-8">
            {/* HOT PICK: 2x2 Spacious Grid */}
            {(data.hotPicks || []).length > 0 && (
              <section id="hot-pick" aria-labelledby="sec-hotpick" className="scroll-mt-20">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 id="sec-hotpick" className="text-lg font-bold text-white">
                      🔥 {copy.hotPickTitle}
                    </h2>
                    <p className="text-xs text-zinc-500">{copy.hotPickSub}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {data.hotPicks.map((hp) => {
                    const s = byTicker.get(hp.ticker);
                    if (!s) return null;
                    const v = view(s);
                    const isSel = selected === s.ticker;
                    const reasonText = copy[`reason_${hp.reasonKey}` as const];
                    const tagText = copy[`tag_${hp.tagKey}` as const];
                    const deltaStr = `${hp.deltaScore > 0 ? "+" : ""}${hp.deltaScore.toFixed(1)}`;
                    const deltaColor =
                      hp.deltaScore > 0
                        ? "text-emerald-400"
                        : hp.deltaScore < 0
                        ? "text-rose-400"
                        : "text-zinc-500";
                    const isHighEdge = hp.score >= 8.0;
                    return (
                      <div
                        key={hp.ticker}
                        onClick={() => selectTicker(s.ticker, "hot_pick")}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectTicker(s.ticker, "hot_pick");
                          }
                        }}
                        aria-pressed={isSel}
                        className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                          isSel
                            ? "border-amber-400 bg-zinc-800/90"
                            : "border-zinc-800 bg-zinc-950 hover:border-zinc-700 hover:bg-zinc-900"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <StarToggle
                                ticker={s.ticker}
                                active={watchlistSet.has(s.ticker)}
                                locale={locale}
                                onToggle={toggleWatchlist}
                              />
                              <span className="font-mono text-lg font-extrabold text-white">{s.ticker}</span>
                              <span
                                className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                                  isHighEdge
                                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                                    : "bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30"
                                }`}
                              >
                                {isHighEdge ? copy.radarHighEdge : copy.radarVolAlert}
                              </span>
                            </div>
                            <div className="mt-1 truncate text-xs text-zinc-400">
                              {s.name} · <span className="text-zinc-500">{reasonText}</span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right font-mono">
                            <div className="text-base font-bold text-zinc-100">${v.price.toFixed(2)}</div>
                            <div className={`text-xs font-semibold ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              {fmtPct(v.changePct)}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3.5 flex items-center justify-between border-t border-zinc-800/80 pt-2.5">
                          <span className="rounded-md bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-zinc-200 ring-1 ring-zinc-700/80">
                            {tagText}
                          </span>
                          <div className="flex items-center gap-2 font-mono text-sm">
                            <span className="font-extrabold text-emerald-300">{hp.score.toFixed(1)}/10</span>
                            <span className={`text-xs font-semibold ${deltaColor}`}>
                              {copy.deltaLabel} {deltaStr}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* MY WATCHLIST (collapsed slim bar when empty) */}
            <section id="watchlist" aria-labelledby="sec-watchlist" className="scroll-mt-20">
              {watchlistStocks.length === 0 ? (
                <div className="flex items-center justify-between rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-3.5 py-2 text-xs text-zinc-500">
                  <div className="flex items-center gap-2">
                    <span id="sec-watchlist" className="font-semibold text-zinc-300">
                      ★ {copy.watchlistTitle} (0)
                    </span>
                    <span className="hidden sm:inline">— {copy.watchlistEmpty}</span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-2.5 flex items-baseline justify-between gap-2">
                    <div>
                      <h2 id="sec-watchlist" className="text-base font-bold text-white">
                        ★ {copy.watchlistTitle}
                      </h2>
                      <p className="text-xs text-zinc-500">{copy.watchlistSub}</p>
                    </div>
                    <span className="font-mono text-xs text-zinc-500">
                      {watchlistStocks.length} {copy.tickersSuffix}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {watchlistStocks.map((s) => {
                      const v = view(s);
                      const isSel = selected === s.ticker;
                      const deltaStr = `${s.deltaScore > 0 ? "+" : ""}${s.deltaScore.toFixed(1)}`;
                      const deltaColor =
                        s.deltaScore > 0
                          ? "text-emerald-400"
                          : s.deltaScore < 0
                          ? "text-rose-400"
                          : "text-zinc-500";
                      return (
                        <div
                          key={s.ticker}
                          onClick={() => selectTicker(s.ticker, "watchlist")}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              selectTicker(s.ticker, "watchlist");
                            }
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                            isSel ? "border-amber-400 bg-zinc-800/90" : "border-zinc-800 bg-zinc-950 hover:bg-zinc-900"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <StarToggle
                              ticker={s.ticker}
                              active
                              locale={locale}
                              onToggle={toggleWatchlist}
                            />
                            <div className="min-w-0">
                              <div className="font-mono text-sm font-bold text-white">{s.ticker}</div>
                              <div className="truncate text-[11px] text-zinc-500">{sectorLabel(s.sectorSlug, s.sector, locale)}</div>
                            </div>
                          </div>
                          <div className="text-right font-mono">
                            <div className="text-xs font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                            <div className={`text-[11px] ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              {fmtPct(v.changePct)}
                            </div>
                          </div>
                          <div className="text-right font-mono">
                            <ScorePill stock={s} locale={locale} compact />
                            <div className={`mt-0.5 text-[10px] font-bold ${deltaColor}`}>Δ {deltaStr}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* SECTION 1: GICS Sector Grid (Top 6 by default, expandable to all 11) */}
            <section aria-labelledby="sec-sectors">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="sec-sectors" className="text-lg font-bold text-white">
                    {copy.sec1Title}
                  </h2>
                  <p className="text-xs text-zinc-500">{copy.sec1Sub}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {filterPills.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => {
                        setFilter(p.key);
                        trackEvent("tool_use", {
                          tool_name: "score_filter",
                          action: `filter_${p.key}`,
                          source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
                        });
                      }}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        filter === p.key ? "bg-amber-400 text-zinc-950" : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {visibleSectors.map((grp) => {
                  const sectorStocks = grp.tickers
                    .map((tkr) => byTicker.get(tkr))
                    .filter((s): s is Stock => Boolean(s))
                    .filter(matches);
                  return (
                    <div key={grp.slug} className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                      <div className="flex items-center justify-between border-b border-zinc-800/80 bg-zinc-900/70 px-3.5 py-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                          {sectorLabel(grp.slug, grp.name, locale)}
                        </h3>
                        <span className="font-mono text-[10px] text-zinc-500">{copy.top3Tag}</span>
                      </div>
                      <div className="divide-y divide-zinc-900">
                        {sectorStocks.length === 0 ? (
                          <div className="px-3.5 py-4 text-center text-xs text-zinc-600">{copy.noMatches}</div>
                        ) : (
                          sectorStocks.map((s) => {
                            const v = view(s);
                            const isSel = selected === s.ticker;
                            return (
                              <div
                                key={s.ticker}
                                onClick={() => selectTicker(s.ticker, "sector")}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    selectTicker(s.ticker, "sector");
                                  }
                                }}
                                aria-pressed={isSel}
                                className={`flex w-full cursor-pointer items-center justify-between gap-2 border-l-[3px] px-3 py-2 text-left transition-colors ${
                                  isSel ? "border-amber-400 bg-zinc-800/90" : "border-transparent hover:bg-zinc-900"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <StarToggle
                                      ticker={s.ticker}
                                      active={watchlistSet.has(s.ticker)}
                                      locale={locale}
                                      onToggle={toggleWatchlist}
                                    />
                                    <span className="whitespace-nowrap font-mono text-sm font-bold text-zinc-100">{s.ticker}</span>
                                    {s.sectorRank && (
                                      <span className="rounded bg-zinc-800 px-1 font-mono text-[10px] text-zinc-400">#{s.sectorRank}</span>
                                    )}
                                    {s.daysToEarnings !== null && s.daysToEarnings <= 14 && (
                                      <span title={`${copy.earningsIn} ${s.daysToEarnings}${copy.daysUnit}`} className="text-[11px]">
                                        ⚠️
                                      </span>
                                    )}
                                  </div>
                                  <div className="truncate pl-5 text-[11px] text-zinc-500">{s.name}</div>
                                </div>

                                <div className="shrink-0 text-right font-mono">
                                  <div className="text-xs font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                                  <div className={`text-[11px] ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                    {fmtPct(v.changePct)}
                                  </div>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                  <div className="text-right font-mono">
                                    <div className="text-[10px] text-zinc-500">{copy.ivLabel}</div>
                                    <div className="text-xs font-semibold text-amber-300">{s.iv.toFixed(0)}%</div>
                                  </div>
                                  <ScorePill stock={s} locale={locale} compact />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {filter === "all" && needle.length === 0 && (data.sectorLeaders || []).length > 6 && (
                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showAllSectors;
                      setShowAllSectors(next);
                      trackEvent("tool_use", {
                        tool_name: "sector_grid_toggle",
                        action: next ? "expand_all_11" : "collapse_top_6",
                        source_page: "/",
                      });
                    }}
                    className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-zinc-300 hover:border-zinc-700 hover:text-white"
                  >
                    {showAllSectors ? copy.collapseSectors : copy.showAllSectors}
                  </button>
                </div>
              )}
            </section>

            {/* SECTION 2: Next 7-Day Earnings Radar */}
            <section id="upcoming-earnings" aria-labelledby="sec-earnings" className="scroll-mt-20">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 id="sec-earnings" className="text-lg font-bold text-white">
                    {copy.sec2Title}
                  </h2>
                  <p className="text-xs text-zinc-500">{copy.sec2Sub}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setEarningsMode("er_play");
                        setEarningsSort("score");
                        trackEvent("tool_use", { tool_name: "earnings_mode_toggle", action: "er_play", source_page: "/" });
                      }}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        earningsMode === "er_play" ? "bg-amber-400 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {copy.erPlayMode}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEarningsMode("dodge_risk");
                        setEarningsSort("soonest");
                        trackEvent("tool_use", { tool_name: "earnings_mode_toggle", action: "dodge_risk", source_page: "/" });
                      }}
                      className={`cursor-pointer rounded-md px-2.5 py-1 transition-colors ${
                        earningsMode === "dodge_risk" ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {copy.dodgeRiskMode}
                    </button>
                  </div>

                  <select
                    value={earningsSort}
                    onChange={(e) => {
                      const val = e.target.value as EarningsSort;
                      setEarningsSort(val);
                      trackEvent("tool_use", { tool_name: "earnings_sort", action: val, source_page: "/" });
                    }}
                    aria-label={copy.sortLabel}
                    className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-200"
                  >
                    <option value="score">{copy.sortLabel}: {copy.sortScore}</option>
                    <option value="soonest">{copy.sortLabel}: {copy.sortSoonest}</option>
                    <option value="avg_move">{copy.sortLabel}: {copy.sortAvgMove}</option>
                    <option value="iv_hv">{copy.sortLabel}: {copy.sortIvHv}</option>
                  </select>

                  <span className="font-mono text-xs text-zinc-500">
                    {earnings7dStocks.length} {copy.tickersSuffix}
                  </span>
                </div>
              </div>

              {earningsMode === "er_play" && (
                <div className="mb-2.5 rounded-lg border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-xs text-amber-200/90">
                  ⚠️ {copy.erRiskBanner}
                </div>
              )}

              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[660px] border-collapse text-left text-sm">
                    <thead className="bg-zinc-900 text-[11px] uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">{copy.colTicker}</th>
                        <th className="px-2 py-2 text-right">{copy.colPrice}</th>
                        <th className="px-2 py-2">{copy.colEarningsCountdown}</th>
                        <th className="px-2 py-2 text-right">{copy.colIvHv}</th>
                        <th className="px-3 py-2 text-right">{copy.colScore}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-900">
                      {earnings7dStocks.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-xs text-zinc-500">
                            {copy.noEarnings7d}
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
                                <div className="flex items-center gap-1.5">
                                  <StarToggle
                                    ticker={s.ticker}
                                    active={watchlistSet.has(s.ticker)}
                                    locale={locale}
                                    onToggle={toggleWatchlist}
                                  />
                                  <span className="whitespace-nowrap font-mono font-bold text-zinc-100">{s.ticker}</span>
                                  <span className="whitespace-nowrap rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                    {sectorLabel(s.sectorSlug, s.sector, locale)}
                                  </span>
                                </div>
                                <div className="truncate pl-5 text-[11px] text-zinc-500 max-w-[200px]">{s.name}</div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                                <div className="font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                                <div className={`text-xs ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(v.changePct)}</div>
                              </td>
                              <td className="px-2 py-2">
                                <EarningsBadge stock={s} locale={locale} showImplied />
                              </td>
                              <td className="px-2 py-2 text-right font-mono text-xs whitespace-nowrap">
                                <div>
                                  <span className="font-semibold text-amber-300">{s.iv.toFixed(0)}%</span>
                                  <span className="text-zinc-600"> / </span>
                                  <span className="text-sky-300">{s.hv.toFixed(0)}%</span>
                                </div>
                                <div className="text-[10px] text-zinc-500">×{s.ivHvRatio.toFixed(2)}</div>
                              </td>
                              <td className="px-3 py-2 text-right whitespace-nowrap">
                                {earningsMode === "er_play" ? (
                                  <ErPlayPill er={scoreErPlay(s, locale)} />
                                ) : (
                                  <ScorePill stock={s} locale={locale} />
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
                    {copy.sec3Title}
                  </h2>
                  <p className="text-xs text-zinc-500">{copy.sec3Sub}</p>
                </div>
                <span className="font-mono text-xs text-zinc-500">
                  {moverStocks.length} {copy.tickersSuffix}
                </span>
              </div>

              <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead className="bg-zinc-900 text-[11px] uppercase tracking-wide text-zinc-500">
                      <tr>
                        <th className="px-3 py-2">{copy.colTicker}</th>
                        <th className="px-2 py-2 text-right">{copy.colLiveSnapPrice}</th>
                        <th className="px-2 py-2 text-right">{copy.colPrevDayPct}</th>
                        <th className="px-2 py-2 text-right">{copy.colIvPct}</th>
                        <th className="px-2 py-2 text-right">{copy.colSpread}</th>
                        <th className="px-3 py-2 text-right">{copy.colScore}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-900">
                      {moverStocks.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-xs text-zinc-500">
                            {copy.noMovers}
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
                                <div className="flex items-center gap-1.5">
                                  <StarToggle
                                    ticker={s.ticker}
                                    active={watchlistSet.has(s.ticker)}
                                    locale={locale}
                                    onToggle={toggleWatchlist}
                                  />
                                  <span className="whitespace-nowrap font-mono font-bold text-zinc-100">{s.ticker}</span>
                                  <span className="whitespace-nowrap rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                                    {sectorLabel(s.sectorSlug, s.sector, locale)}
                                  </span>
                                </div>
                                <div className="truncate pl-5 text-[11px] text-zinc-500 max-w-[200px]">{s.name}</div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                                <div className="font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                                <div className={`text-[11px] ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(v.changePct)}</div>
                              </td>
                              <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                                <span
                                  className={`inline-block rounded px-1.5 py-0.5 text-xs font-bold ${
                                    s.prevDayChangePct >= 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"
                                  }`}
                                >
                                  {fmtPct(s.prevDayChangePct)}
                                </span>
                              </td>
                              <td className="px-2 py-2 text-right font-mono text-amber-300 whitespace-nowrap">{s.iv.toFixed(0)}%</td>
                              <td className={`px-2 py-2 text-right font-mono text-xs whitespace-nowrap ${s.ivHvSpread >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                {s.ivHvSpread >= 0 ? "+" : ""}
                                {s.ivHvSpread.toFixed(1)} {copy.ptsUnit}
                              </td>
                              <td className="px-3 py-2 text-right whitespace-nowrap">
                                <ScorePill stock={s} locale={locale} />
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
            <DetailPanel
              stock={sel}
              quote={live[sel.ticker]}
              liveAsOf={liveAsOf}
              session={session}
              snapshotEt={data.generatedAtEt}
              historyPoints={scoreHistory[sel.ticker] ?? []}
              isWatchlisted={watchlistSet.has(sel.ticker)}
              onToggleWatchlist={toggleWatchlist}
              locale={locale}
              onClose={() => setSelected(null)}
            />
          ) : (
            <aside className="hidden rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500 xl:sticky xl:top-20 xl:block xl:self-start">
              <div className="mb-2 text-4xl">👈</div>
              {copy.detailEmptyPrompt}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailPanel({
  stock: s,
  quote,
  liveAsOf,
  session,
  snapshotEt,
  historyPoints,
  isWatchlisted,
  onToggleWatchlist,
  locale,
  onClose,
}: {
  stock: Stock;
  quote?: LiveQuote;
  liveAsOf: number | null;
  session: MarketSession;
  snapshotEt: string;
  historyPoints: ScoreHistoryPoint[];
  isWatchlisted: boolean;
  onToggleWatchlist: (ticker: string) => void;
  locale: Locale;
  onClose: () => void;
}) {
  const copy = t(locale);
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
  const bandLabel = locale === "zh" ? style.labelZh : style.labelEn;
  const rangePos = s.high52 > s.low52 ? ((price - s.low52) / (s.high52 - s.low52)) * 100 : 50;
  const maxV = Math.max(s.iv, s.hv) * 1.15;

  return (
    <aside className="fixed inset-0 z-40 overflow-y-auto bg-zinc-950 p-4 pb-8 xl:sticky xl:top-20 xl:z-10 xl:max-h-[calc(100vh-5.5rem)] xl:self-start xl:rounded-xl xl:border xl:border-zinc-800">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <StarToggle
              ticker={s.ticker}
              active={isWatchlisted}
              locale={locale}
              onToggle={onToggleWatchlist}
            />
            <h2 className="font-mono text-2xl font-extrabold text-white">{s.ticker}</h2>
            <span className="text-sm text-zinc-400">{s.name}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
              {sectorLabel(s.sectorSlug, s.sector, locale)}
              {s.sectorRank ? ` · ${copy.topTagPrefix} ${s.sectorRank}` : ""}
            </span>
            <EarningsBadge stock={s} locale={locale} showImplied />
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
            {session === "live" && quote ? (
              <span className="inline-flex items-center gap-1 text-emerald-400/90">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {copy.sessionLive}
                {liveAsOf ? ` · ${new Date(liveAsOf).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET` : ""}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 ${
                  session === "pre" || session === "after" ? "text-amber-300/90" : "text-zinc-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    session === "pre" || session === "after" ? "bg-amber-400" : "bg-zinc-500"
                  }`}
                />
                {session === "pre" ? copy.sessionPre : session === "after" ? copy.sessionAfter : copy.sessionClosed}
                {` · ${snapshotEt}`}
              </span>
            )}
          </div>
        </div>
        <ScorePill stock={s} locale={locale} big />
      </div>
      <div className={`mt-1 text-right text-xs font-bold ${style.text}`}>{bandLabel}</div>

      <div className="mt-3">
        <PriceChart key={s.ticker} intraday={intraday} daily={s.daily} prevClose={quote?.prev ?? s.prevClose} />
      </div>

      <section className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-400">{copy.ivVsHvTitle}</h3>
        {[
          {
            label: copy.ivAtm,
            v: s.iv,
            color: "bg-amber-400",
            suffix: `${s.ivSource === "proxy" ? " est." : s.ivDte ? ` · ${s.ivDte}DTE` : ""} · IVP ${s.ivp ?? 50}%`,
          },
          { label: copy.hv30, v: s.hv, color: "bg-sky-400", suffix: "" },
        ].map((r) => (
          <div key={r.label} className="mb-1.5 flex items-center gap-2 text-xs">
            <span className="w-20 text-zinc-400">{r.label}</span>
            <div className="h-3 flex-1 rounded bg-zinc-800">
              <div className={`h-full rounded ${r.color}`} style={{ width: `${Math.min(100, (r.v / maxV) * 100)}%` }} />
            </div>
            <span className="w-32 text-right font-mono text-zinc-200">
              {r.v.toFixed(1)}%<span className="text-[10px] text-zinc-400">{r.suffix}</span>
            </span>
          </div>
        ))}
        <div className="mt-1 flex justify-between font-mono text-xs">
          <span className="text-zinc-400">{copy.ivHvSpreadLabel}</span>
          <span className={s.ivHvSpread >= 0 ? "text-emerald-400" : "text-rose-400"}>
            {s.ivHvSpread >= 0 ? "+" : ""}
            {s.ivHvSpread.toFixed(1)} {copy.ptsUnit} · ×{s.ivHvRatio.toFixed(2)}
          </span>
        </div>
      </section>

      <section className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-400">
          {copy.whyScorePrefix} {s.score.toFixed(1)}/10?
        </h3>
        {s.breakdown.map((b) => {
          const isNeg = b.points < 0;
          return (
            <div key={b.key} className={`mb-2 last:mb-0 ${isNeg ? "border-l-2 border-rose-500/60 pl-2" : ""}`}>
              <div className={`flex justify-between text-xs font-semibold ${isNeg ? "text-rose-300" : "text-zinc-200"}`}>
                <span>{b.label}</span>
                <span className={`font-mono ${isNeg ? "text-rose-400" : "text-zinc-300"}`}>
                  {b.points > 0 ? "+" : ""}
                  {b.points.toFixed(1)}
                  {b.max > 0 ? ` / ${b.max}` : ""}
                </span>
              </div>
              <div className="text-[11px] text-zinc-500">{b.note}</div>
            </div>
          );
        })}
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
          <span className={rangePos >= 85 ? "font-semibold text-amber-300" : "text-zinc-400"}>
            {Math.round(rangePos)}% of 52w
          </span>
          <span>${s.high52.toFixed(0)}</span>
        </div>
        <div className="relative h-1.5 rounded-full bg-zinc-800">
          <div className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded bg-amber-400" style={{ left: `${Math.max(0, Math.min(100, rangePos))}%` }} />
        </div>
      </div>

      <div id="score-history" className="mt-3 scroll-mt-20">
        <ScoreHistoryChart points={historyPoints} locale={locale} />
      </div>

      <div id="estimator" className="mt-3 pb-8 scroll-mt-20">
        <Estimator key={s.ticker} stock={s} price={price} />
      </div>
    </aside>
  );
}
