"use client";

import { useEffect, useMemo, useState } from "react";
import type { Band, LiveQuote, LiveSeries, MarketData, Stock } from "@/lib/types";
import { fetchLiveQuotes, fetchLiveSeries } from "@/lib/live";
import { PriceChart } from "./PriceChart";
import { Estimator } from "./Estimator";

type Tab = "all" | "green" | "yellow" | "red" | "earn";
type Sort = "score" | "earnings" | "iv" | "spread";

const BAND_STYLE: Record<Band, { pill: string; dot: string; label: string; text: string }> = {
  green: { pill: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40", dot: "bg-emerald-400", label: "Suitable to Trade", text: "text-emerald-400" },
  yellow: { pill: "bg-amber-400/15 text-amber-300 ring-amber-400/40", dot: "bg-amber-400", label: "Uncertain", text: "text-amber-300" },
  red: { pill: "bg-rose-500/15 text-rose-300 ring-rose-500/40", dot: "bg-rose-500", label: "Not Recommended", text: "text-rose-400" },
};

function ScorePill({ stock, big = false }: { stock: Stock; big?: boolean }) {
  const s = BAND_STYLE[stock.band];
  return (
    <span className="group relative inline-block">
      <span
        tabIndex={0}
        className={`inline-flex cursor-help items-center gap-1.5 rounded-full font-mono font-bold ring-1 ${s.pill} ${
          big ? "px-4 py-1.5 text-2xl" : "px-2.5 py-0.5 text-sm"
        }`}
      >
        <span className={`h-2 w-2 rounded-full ${s.dot}`} />
        {stock.score}
        <span className="text-[10px] font-medium opacity-60">/10</span>
      </span>
      {/* breakdown tooltip */}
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

function EarningsBadge({ stock, showMove = true }: { stock: Stock; showMove?: boolean }) {
  if (stock.daysToEarnings === null) return <span className="text-xs text-zinc-600">—</span>;
  const danger = stock.daysToEarnings <= 14;
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span
        title={`${stock.earningsDate}${stock.earningsTime ? " · " + stock.earningsTime : ""}`}
        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold ring-1 ${
          danger ? "bg-rose-500/15 text-rose-300 ring-rose-500/40" : "bg-zinc-800 text-zinc-400 ring-zinc-700"
        }`}
      >
        {danger && "⚠️"} {stock.daysToEarnings === 0 ? "Earnings today" : `Earnings in ${stock.daysToEarnings}d`}
      </span>
      {showMove && stock.avgEarningsMovePct !== null && (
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
          <form method="POST" action={endpoint || undefined} target="_blank" onSubmit={(e) => !endpoint && e.preventDefault()} className="mt-2 flex gap-2">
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

function VolBar({ iv, hv, max }: { iv: number; hv: number; max: number }) {
  const w = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className="w-24 space-y-0.5" aria-label={`IV ${iv}% vs HV ${hv}%`}>
      <div className="h-1.5 rounded-full bg-zinc-800">
        <div className="h-full rounded-full bg-amber-400" style={{ width: w(iv) }} />
      </div>
      <div className="h-1.5 rounded-full bg-zinc-800">
        <div className="h-full rounded-full bg-sky-400" style={{ width: w(hv) }} />
      </div>
    </div>
  );
}

const fmtPct = (n: number, d = 2) => `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`;

export function MondayBullApp({ data }: { data: MarketData }) {
  const [tab, setTab] = useState<Tab>("all");
  const [sector, setSector] = useState("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("score");
  const [selected, setSelected] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, LiveQuote>>({});
  const [liveAsOf, setLiveAsOf] = useState<number | null>(null);
  const [liveState, setLiveState] = useState<"loading" | "live" | "snapshot">("loading");

  // Live quotes via our same-origin /api/quotes proxy; refresh every 60s while the tab is visible.
  // On failure we keep the last good live values, or fall back to the GitHub Actions snapshot.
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

  const view = (s: Stock) => {
    const l = live[s.ticker];
    return l
      ? { price: l.price, changePct: l.changePct, isLive: true }
      : { price: s.price, changePct: s.changePct, isLive: false };
  };

  const counts = useMemo(
    () => ({
      all: data.stocks.length,
      green: data.stocks.filter((s) => s.band === "green").length,
      yellow: data.stocks.filter((s) => s.band === "yellow").length,
      red: data.stocks.filter((s) => s.band === "red").length,
      earn: data.stocks.filter((s) => s.daysToEarnings !== null && s.daysToEarnings <= 14).length,
    }),
    [data.stocks]
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = data.stocks.filter((s) => {
      if (tab === "green" && s.band !== "green") return false;
      if (tab === "yellow" && s.band !== "yellow") return false;
      if (tab === "red" && s.band !== "red") return false;
      if (tab === "earn" && !(s.daysToEarnings !== null && s.daysToEarnings <= 14)) return false;
      if (sector !== "all" && s.sectorSlug !== sector) return false;
      if (needle && !(s.ticker.toLowerCase().includes(needle) || s.name.toLowerCase().includes(needle))) return false;
      return true;
    });
    const e = (s: Stock) => (s.daysToEarnings === null ? 9999 : s.daysToEarnings);
    list.sort((a, b) => {
      if (sort === "earnings") return e(a) - e(b) || b.score - a.score;
      if (sort === "iv") return b.iv - a.iv;
      if (sort === "spread") return b.ivHvSpread - a.ivHvSpread;
      return b.score - a.score || a.ticker.localeCompare(b.ticker);
    });
    return list;
  }, [data.stocks, tab, sector, q, sort]);

  const maxVol = useMemo(() => Math.max(...data.stocks.map((s) => Math.max(s.iv, s.hv))), [data.stocks]);
  const sel = data.stocks.find((s) => s.ticker === selected) ?? null;

  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: `All (${counts.all})` },
    { key: "green", label: `🟢 Suitable 7–10 (${counts.green})` },
    { key: "yellow", label: `🟡 Uncertain 3–6 (${counts.yellow})` },
    { key: "red", label: `🔴 Avoid 0–2 (${counts.red})` },
    { key: "earn", label: `⚠️ Earnings ≤ 14d (${counts.earn})` },
  ];

  return (
    <div>
      {/* Market strip */}
      <div className="border-b border-zinc-800 bg-zinc-950">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 font-mono text-xs">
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
        <div className="mx-auto max-w-[1500px] px-4 py-6">
          <div className="flex items-center gap-3">
            <span className="text-3xl" aria-hidden>
              🐂
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Monday<span className="text-amber-400">Bull</span>
              </h1>
              <p className="text-sm font-semibold text-zinc-300 sm:text-base">S&amp;P 500 Sector Leaders &amp; 14-Day Earnings Radar for Options Sellers</p>
              <p className="text-xs italic text-amber-300/80">Disciplined Theta, Zero Landmines.</p>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 py-4">
        {/* Controls */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === t.key ? "bg-amber-400 text-zinc-950" : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ticker or company…"
            aria-label="Search"
            className="w-56 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-400"
          />
          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            aria-label="Sector"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-200"
          >
            <option value="all">All sectors</option>
            {data.sectors.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Sort"
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-200"
          >
            <option value="score">Sort: Score (High → Low)</option>
            <option value="earnings">Sort: Earnings soonest</option>
            <option value="iv">Sort: Highest IV</option>
            <option value="spread">Sort: Biggest IV–HV spread</option>
          </select>
          <span className="ml-auto flex items-center gap-3">
            <span className="font-mono text-xs text-zinc-500">{rows.length} shown</span>
            <WeeklyRadar />
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_480px]">
          {/* Table */}
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
            <div className="max-h-[78vh] overflow-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-zinc-900 text-[11px] uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="px-3 py-2">Ticker</th>
                    <th className="px-2 py-2 text-right">Price</th>
                    <th className="px-2 py-2 text-right">IV</th>
                    <th className="px-2 py-2 text-right">HV30</th>
                    <th className="hidden px-2 py-2 md:table-cell">IV vs HV</th>
                    <th className="hidden px-2 py-2 text-right md:table-cell">Spread</th>
                    <th className="px-2 py-2">Earnings</th>
                    <th className="px-3 py-2 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-900">
                  {rows.map((s) => {
                    const v = view(s);
                    return (
                      <tr
                        key={s.ticker}
                        onClick={() => setSelected(s.ticker)}
                        aria-selected={selected === s.ticker}
                        className={`cursor-pointer transition-colors ${selected === s.ticker ? "bg-zinc-800/90" : "hover:bg-zinc-900"}`}
                      >
                        <td className={`border-l-[3px] px-3 py-2 ${selected === s.ticker ? "border-amber-400" : "border-transparent"}`}>
                          <div className="font-mono font-bold text-zinc-100">{s.ticker}</div>
                          <div className="flex max-w-[190px] items-center gap-1.5 truncate text-[11px] text-zinc-500">
                            <span className="truncate">{s.name}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            <span className="rounded bg-zinc-800 px-1 text-[10px] text-zinc-400">
                              {s.sector}
                              {s.sectorRank ? ` #${s.sectorRank}` : ""}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right font-mono">
                          <div className="font-semibold text-zinc-100">${v.price.toFixed(2)}</div>
                          <div className={`text-xs ${v.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtPct(v.changePct)}</div>
                          {v.isLive ? (
                            <div className="flex items-center justify-end gap-1 text-[9px] font-semibold uppercase text-emerald-400/80">
                              <span className="h-1 w-1 rounded-full bg-emerald-400" />
                              live
                            </div>
                          ) : (
                            <div className="text-[9px] uppercase text-zinc-600">snap</div>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-amber-300">
                          {s.iv.toFixed(0)}%{s.ivSource === "proxy" && <span title="Proxy estimate (HV×1.1)" className="text-[9px] text-zinc-500"> est</span>}
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-sky-300">{s.hv.toFixed(0)}%</td>
                        <td className="hidden px-2 py-2 md:table-cell">
                          <VolBar iv={s.iv} hv={s.hv} max={maxVol} />
                        </td>
                        <td className={`hidden px-2 py-2 text-right font-mono text-xs md:table-cell ${s.ivHvSpread >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {s.ivHvSpread >= 0 ? "+" : ""}
                          {s.ivHvSpread.toFixed(1)}
                          <div className="text-[10px] text-zinc-500">×{s.ivHvRatio.toFixed(2)}</div>
                        </td>
                        <td className="px-2 py-2">
                          <EarningsBadge stock={s} />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <ScorePill stock={s} />
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-10 text-center text-zinc-500">
                        No tickers match. Even cows need the right pasture — loosen your filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail panel: sticky side panel on desktop, full-screen sheet on mobile */}
          {sel ? (
            <DetailPanel stock={sel} quote={live[sel.ticker]} liveAsOf={liveAsOf} onClose={() => setSelected(null)} />
          ) : (
            <aside className="hidden rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500 lg:block">
              <div className="mb-2 text-4xl">👈</div>
              Pick a ticker to see its live chart, score breakdown and a quick CSP / covered-call premium estimate.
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

  // Live 1D intraday series for the selected ticker (falls back to the snapshot series)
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
    <aside className="fixed inset-0 z-40 overflow-y-auto bg-zinc-950 p-4 pb-8 lg:sticky lg:top-3 lg:z-10 lg:max-h-[calc(100vh-1.5rem)] lg:self-start lg:rounded-xl lg:border lg:border-zinc-800">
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

      {/* IV vs HV */}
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

      {/* Score breakdown */}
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

      {/* Technicals */}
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
