#!/usr/bin/env node
/**
 * MondayBull data pipeline.
 *
 * Universe  = Top 3 market-cap leaders per GICS sector (from a curated candidate pool,
 *             ranked by live market cap)  +  S&P 500 names reporting earnings in the next 14 days
 *             (Nasdaq public earnings calendar ∩ S&P 500 constituents list), deduplicated.
 * Metrics   = price, 30d HV (annualised log-return stdev), ATM IV (Yahoo options chain, ~30 DTE),
 *             RSI(14), SMA50/200, next earnings, 0–10 suitability score.
 * IV fallback (documented): if the options chain is rate-limited / empty / implausible,
 *             IV = HV30 × 1.10 and `ivSource` = "proxy" (UI shows an "est." tag).
 *
 * Build-saver: market.json is only rewritten when the data (excluding timestamps) changed.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { roundHalf, scoreStock } from "../lib/scoring.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data", "market.json");
const HISTORY_OUT = path.join(ROOT, "public", "data", "score-history.json");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const EARNINGS_WINDOW_DAYS = 14;
const MAX_EARNINGS_TICKERS = 25;
const TOP_N_PER_SECTOR = 3;
const LARGE_CAP_MIN = 50e9;
const EXTRA_LARGE_CAPS = [
  "CRM", "NOW", "INTU", "QCOM", "TXN", "AMAT", "LRCX", "MU", "ISRG", "TMO",
  "DHR", "PFE", "GILD", "GS", "MS", "C", "WFC", "BLK", "SCHW", "AXP",
  "LOW", "TJX", "SBUX", "NKE", "CMCSA", "T", "VZ", "BA", "LMT", "DE",
  "UPS", "PM", "MO", "CL", "SLB", "OXY", "AEP", "SRE", "PSA", "NEM",
  "PANW", "PLTR", "ANET", "ADBE", "ACN", "IBM", "INTC", "CSCO"
];

export const SECTORS = [
  { slug: "technology", name: "Technology", gics: "Information Technology", pool: ["NVDA", "MSFT", "AAPL", "AVGO", "ORCL", "AMD"] },
  { slug: "healthcare", name: "Healthcare", gics: "Health Care", pool: ["LLY", "JNJ", "ABBV", "UNH", "MRK"] },
  { slug: "financials", name: "Financials", gics: "Financials", pool: ["BRK-B", "JPM", "V", "MA", "BAC"] },
  { slug: "consumer-discretionary", name: "Consumer Discretionary", gics: "Consumer Discretionary", pool: ["AMZN", "TSLA", "HD", "MCD", "BKNG"] },
  { slug: "communication-services", name: "Communication Services", gics: "Communication Services", pool: ["GOOGL", "META", "NFLX", "TMUS", "DIS"] },
  { slug: "industrials", name: "Industrials", gics: "Industrials", pool: ["GE", "CAT", "RTX", "UBER", "HON", "UNP"] },
  { slug: "consumer-staples", name: "Consumer Staples", gics: "Consumer Staples", pool: ["WMT", "COST", "PG", "KO", "PEP"] },
  { slug: "energy", name: "Energy", gics: "Energy", pool: ["XOM", "CVX", "COP", "WMB", "EOG"] },
  { slug: "utilities", name: "Utilities", gics: "Utilities", pool: ["NEE", "SO", "DUK", "CEG", "VST"] },
  { slug: "real-estate", name: "Real Estate", gics: "Real Estate", pool: ["PLD", "AMT", "WELL", "EQIX", "SPG"] },
  { slug: "materials", name: "Materials", gics: "Materials", pool: ["LIN", "SHW", "SCCO", "FCX", "APD"] },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 2) =>
  n === null || n === undefined || Number.isNaN(n) ? null : Math.round(n * 10 ** d) / 10 ** d;
const norm = (s) => String(s).trim().toUpperCase().replace(/\./g, "-");

async function http(url, opts = {}, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        ...opts,
        headers: { "User-Agent": UA, Accept: "application/json, text/plain, */*", ...(opts.headers || {}) },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 429 && i < retries - 1) {
        await sleep(1200 * (i + 1));
        continue;
      }
      return res;
    } catch {
      if (i === retries - 1) return null;
      await sleep(800);
    }
  }
  return null;
}

async function yahooSession() {
  try {
    const r1 = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
    const cookie = (r1.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).join("; ");
    if (!cookie) return null;
    const r2 = await http("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { Cookie: cookie } });
    if (!r2?.ok) return null;
    const crumb = (await r2.text()).trim();
    if (!crumb || crumb.includes("<")) return null;
    return { cookie, crumb };
  } catch {
    return null;
  }
}

// ---------- math ----------
const sma = (v, p) => (v.length >= p ? v.slice(-p).reduce((a, b) => a + b, 0) / p : null);

function hv30(closes) {
  if (closes.length < 32) return null;
  const rets = [];
  for (let i = 1; i < closes.length; i++) if (closes[i] > 0 && closes[i - 1] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
  const w = rets.slice(-30);
  const mean = w.reduce((a, b) => a + b, 0) / w.length;
  const variance = w.reduce((a, b) => a + (b - mean) ** 2, 0) / (w.length - 1);
  return Math.sqrt(variance) * Math.sqrt(252) * 100;
}

/** Compute 1-year IVP (0..100): percentage of rolling 30d HV observations below current IV (or HV30). */
function computeIvp(closes, currentIv) {
  if (closes.length < 35) return 50;
  const rets = [];
  for (let i = 1; i < closes.length; i++) if (closes[i] > 0 && closes[i - 1] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
  const hvs = [];
  for (let i = 30; i <= rets.length; i++) {
    const w = rets.slice(i - 30, i);
    const mean = w.reduce((a, b) => a + b, 0) / w.length;
    const variance = w.reduce((a, b) => a + (b - mean) ** 2, 0) / (w.length - 1);
    hvs.push(Math.sqrt(variance) * Math.sqrt(252) * 100);
  }
  if (!hvs.length) return 50;
  const ref = currentIv ?? hvs[hvs.length - 1];
  const below = hvs.filter((x) => x <= ref).length;
  return Math.round((below / hvs.length) * 100);
}

function rsi14(closes) {
  if (closes.length < 16) return null;
  let gain = 0, loss = 0;
  for (let i = 1; i <= 14; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  gain /= 14; loss /= 14;
  for (let i = 15; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * 13 + Math.max(d, 0)) / 14;
    loss = (loss * 13 + Math.max(-d, 0)) / 14;
  }
  return loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
}

// ---------- ET dates ----------
const etDate = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d); // YYYY-MM-DD
function daysFromToday(dateStr, todayStr) {
  if (!dateStr) return null;
  const a = Date.parse(todayStr + "T00:00:00Z");
  const b = Date.parse(dateStr + "T00:00:00Z");
  return Number.isNaN(b) ? null : Math.round((b - a) / 86400000);
}

// ---------- sources ----------
async function fetchSp500() {
  // Public dataset of S&P 500 constituents (symbol, name, GICS sector)
  const res = await http("https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv");
  if (!res?.ok) return null;
  const text = await res.text();
  const map = new Map();
  for (const line of text.split("\n").slice(1)) {
    const m = line.match(/^([^,]+),("([^"]*)"|[^,]*),([^,]*)/);
    if (!m) continue;
    map.set(norm(m[1]), { name: (m[3] ?? m[2]).trim(), gics: m[4].trim() });
  }
  return map.size > 400 ? map : null;
}

async function fetchEarningsCalendar(todayStr) {
  const rows = new Map(); // symbol -> {date, marketCap, name, time}
  const start = Date.parse(todayStr + "T00:00:00Z");
  for (let i = 0; i <= EARNINGS_WINDOW_DAYS; i++) {
    const d = new Date(start + i * 86400000);
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const ds = d.toISOString().slice(0, 10);
    const res = await http(`https://api.nasdaq.com/api/calendar/earnings?date=${ds}`, {
      headers: { Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" },
    });
    if (!res?.ok) { console.warn(`  earnings calendar ${ds}: HTTP ${res?.status ?? "net"}`); continue; }
    try {
      const j = await res.json();
      for (const r of j?.data?.rows || []) {
        const sym = norm(r.symbol);
        const cap = Number(String(r.marketCap || "").replace(/[$,]/g, "")) || 0;
        if (!rows.has(sym)) rows.set(sym, { date: ds, marketCap: cap, name: r.name, time: r.time });
      }
    } catch {}
    await sleep(250);
  }
  return rows;
}

async function quoteSummary(sym, session) {
  if (!session) return {};
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(sym)}?modules=price,summaryDetail,calendarEvents&crumb=${encodeURIComponent(session.crumb)}`;
  const res = await http(url, { headers: { Cookie: session.cookie } });
  if (!res?.ok) return {};
  try {
    const r = (await res.json())?.quoteSummary?.result?.[0];
    const e = r?.calendarEvents?.earnings?.earningsDate?.[0]?.raw;
    return {
      marketCap: r?.price?.marketCap?.raw ?? r?.summaryDetail?.marketCap?.raw ?? null,
      name: r?.price?.longName || r?.price?.shortName || null,
      earningsDate: e ? new Date(e * 1000).toISOString().slice(0, 10) : null,
    };
  } catch {
    return {};
  }
}

async function chart(sym, range, interval) {
  const res = await http(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`);
  if (!res?.ok) throw new Error(`chart ${sym} ${range}: HTTP ${res?.status ?? "net"}`);
  const r = (await res.json())?.chart?.result?.[0];
  if (!r) throw new Error(`chart ${sym}: empty`);
  const ts = r.timestamp || [];
  const cl = r.indicators?.quote?.[0]?.close || [];
  const t = [], c = [];
  ts.forEach((x, i) => { if (typeof cl[i] === "number") { t.push(x); c.push(cl[i]); } });
  return { meta: r.meta || {}, t, c };
}

/** ATM implied vol (%) from the expiry closest to 30 DTE (min 14). Returns null on any failure. */
async function atmIv(sym, price, session) {
  if (!session) return null;
  const q = (extra = "") =>
    `https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(sym)}?crumb=${encodeURIComponent(session.crumb)}${extra}`;
  const h = { headers: { Cookie: session.cookie } };
  const r0 = await http(q(), h);
  if (!r0?.ok) return null;
  try {
    const j0 = (await r0.json())?.optionChain?.result?.[0];
    const exps = j0?.expirationDates || [];
    if (!exps.length) return null;
    const now = Date.now() / 1000;
    const cand = exps.filter((e) => (e - now) / 86400 >= 14);
    const target = (cand.length ? cand : exps).reduce((a, b) => (Math.abs((a - now) / 86400 - 30) <= Math.abs((b - now) / 86400 - 30) ? a : b));
    let chain = j0.options?.[0];
    if (chain?.expirationDate !== target) {
      const r1 = await http(q(`&date=${target}`), h);
      if (!r1?.ok) return null;
      chain = (await r1.json())?.optionChain?.result?.[0]?.options?.[0];
    }
    if (!chain) return null;
    const near = (arr) =>
      (arr || [])
        .filter((o) => typeof o.impliedVolatility === "number" && o.impliedVolatility > 0.03 && (o.bid > 0 || o.ask > 0))
        .sort((a, b) => Math.abs(a.strike - price) - Math.abs(b.strike - price))[0];
    const c = near(chain.calls), p = near(chain.puts);
    const ivs = [c, p].filter(Boolean).map((o) => o.impliedVolatility * 100);
    if (!ivs.length) return null;
    const iv = ivs.reduce((a, b) => a + b, 0) / ivs.length;
    return iv >= 8 && iv <= 300 ? { iv, dte: Math.round((target - now) / 86400) } : null;
  } catch {
    return null;
  }
}

/**
 * Historical average earnings move: for each of the last (up to) 4 reported quarters (Nasdaq
 * earnings-surprise table), take the larger of the report-day move and the next-day move
 * (close-to-close) — whichever session carried the BMO/AMC reaction — then average the absolute values.
 */
async function earningsMove(sym, daily, todayStr) {
  const res = await http(`https://api.nasdaq.com/api/company/${encodeURIComponent(sym.replace("-", "."))}/earnings-surprise`, {
    headers: { Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" },
  });
  if (!res?.ok) return { avg: null, n: 0 };
  try {
    const rows = (await res.json())?.data?.earningsSurpriseTable?.rows || [];
    const days = daily.t.map((t) => etDate(new Date(t * 1000)));
    const moves = [];
    for (const r of rows) {
      const m = String(r.dateReported || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (!m) continue;
      const d = `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
      if (d >= todayStr) continue;
      const i = days.findIndex((x) => x >= d);
      if (i < 1 || i + 1 >= daily.c.length) continue;
      const m0 = Math.abs(daily.c[i] / daily.c[i - 1] - 1);
      const m1 = Math.abs(daily.c[i + 1] / daily.c[i] - 1);
      moves.push(Math.max(m0, m1) * 100);
    }
    if (!moves.length) return { avg: null, n: 0 };
    return { avg: moves.reduce((a, b) => a + b, 0) / moves.length, n: moves.length };
  } catch {
    return { avg: null, n: 0 };
  }
}

// ---------- main ----------
async function main() {
  const todayStr = etDate();
  console.log(`MondayBull update — ET date ${todayStr}`);
  const session = await yahooSession();
  console.log(session ? "Yahoo session OK" : "Yahoo session unavailable (options IV will use proxy)");

  const sp500 = await fetchSp500();
  console.log(sp500 ? `S&P 500 constituents: ${sp500.size}` : "S&P 500 list unavailable → fallback: market cap ≥ $15B filter");

  // 1) Sector leaders
  const poolInfo = new Map();
  for (const sec of SECTORS) {
    for (const sym of sec.pool) {
      poolInfo.set(sym, await quoteSummary(sym, session));
      await sleep(150);
    }
  }
  const universe = new Map(); // ticker -> entry
  const sectorLeaders = [];
  for (const sec of SECTORS) {
    const ranked = [...sec.pool].sort(
      (a, b) => (poolInfo.get(b)?.marketCap ?? 0) - (poolInfo.get(a)?.marketCap ?? 0) || sec.pool.indexOf(a) - sec.pool.indexOf(b)
    );
    const top3 = ranked.slice(0, TOP_N_PER_SECTOR);
    sectorLeaders.push({ slug: sec.slug, name: sec.name, tickers: top3 });
    top3.forEach((sym, i) => {
      universe.set(sym, {
        ticker: sym, name: poolInfo.get(sym)?.name || sp500?.get(sym)?.name || sym,
        sector: sec.name, sectorSlug: sec.slug, sectorRank: i + 1,
        marketCap: poolInfo.get(sym)?.marketCap ?? null,
        earningsDate: poolInfo.get(sym)?.earningsDate ?? null, earningsTime: null,
      });
    });
  }
  console.log(`Sector leaders: ${universe.size}`);
  const gicsToSector = new Map(SECTORS.map((s) => [s.gics, s]));

  // 2b) Scan extra S&P 500 large-caps (>= $50B) in one batch quote call to catch big movers outside the sector pools
  if (session) {
    const scanSyms = EXTRA_LARGE_CAPS.filter((s) => !universe.has(s));
    const qUrl = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(scanSyms.join(","))}&crumb=${encodeURIComponent(session.crumb)}`;
    const qRes = await http(qUrl, { headers: { Cookie: session.cookie } });
    if (qRes?.ok) {
      try {
        const rows = (await qRes.json())?.quoteResponse?.result || [];
        const extraMovers = rows
          .filter((r) => (r.marketCap ?? 0) >= LARGE_CAP_MIN && typeof r.regularMarketChangePercent === "number")
          .sort((a, b) => Math.abs(b.regularMarketChangePercent) - Math.abs(a.regularMarketChangePercent))
          .slice(0, 6);
        for (const r of extraMovers) {
          const sym = norm(r.symbol);
          if (universe.has(sym)) continue;
          const g = sp500?.get(sym);
          const sec = gicsToSector.get(g?.gics) || SECTORS.find((s) => s.pool.includes(sym));
          universe.set(sym, {
            ticker: sym, name: g?.name || r.longName || r.shortName || sym,
            sector: sec?.name ?? "Other", sectorSlug: sec?.slug ?? "other", sectorRank: null,
            marketCap: r.marketCap ?? null, earningsDate: null, earningsTime: null,
          });
        }
      } catch {}
    }
  }

  // 2) Upcoming earnings (≤14d) for S&P 500 constituents
  const cal = await fetchEarningsCalendar(todayStr);
  console.log(`Earnings calendar rows (14d): ${cal.size}`);
  const earningsCandidates = [...cal.entries()]
    .filter(([sym, v]) => (sp500 ? sp500.has(sym) : v.marketCap >= 15e9))
    .sort((a, b) => b[1].marketCap - a[1].marketCap)
    .slice(0, MAX_EARNINGS_TICKERS);
  for (const [sym, v] of earningsCandidates) {
    const g = sp500?.get(sym);
    const sec = gicsToSector.get(g?.gics) || SECTORS.find((s) => s.pool.includes(sym));
    const existing = universe.get(sym);
    if (existing) {
      existing.earningsDate = v.date; existing.earningsTime = v.time ?? null; // calendar date wins
      if (!existing.marketCap) existing.marketCap = v.marketCap || null;
    } else {
      universe.set(sym, {
        ticker: sym, name: g?.name || v.name || sym,
        sector: sec?.name ?? "Other", sectorSlug: sec?.slug ?? "other", sectorRank: null,
        marketCap: v.marketCap || null, earningsDate: v.date, earningsTime: v.time ?? null,
      });
    }
  }
  console.log(`Universe after dedupe: ${universe.size}`);

  const bench = {};
  for (const [k, sym] of [["SPY", "SPY"], ["QQQ", "QQQ"], ["VIX", "^VIX"]]) {
    try {
      const c = await chart(sym, "1d", "5m");
      const price = c.meta.regularMarketPrice, prev = c.meta.chartPreviousClose;
      bench[k] = { price: round(price), changePct: round(((price - prev) / prev) * 100) };
    } catch {}
  }
  const vixChangePct = bench.VIX?.changePct ?? 0;

  // 3) Per-ticker metrics
  const stocks = [];
  for (const u of universe.values()) {
    try {
      const [daily, intra] = await Promise.all([chart(u.ticker, "1y", "1d"), chart(u.ticker, "1d", "5m").catch(() => null)]);
      const closes = daily.c;
      const lastBarDate = daily.t.length ? etDate(new Date(daily.t.at(-1) * 1000)) : null;
      const hasTodayBar = lastBarDate === todayStr && closes.length >= 3;
      const prevDayClose = hasTodayBar ? closes.at(-2) : closes.at(-1);
      const prevDayBase = hasTodayBar ? closes.at(-3) : closes.at(-2);
      const prevDayChangePct = prevDayBase ? ((prevDayClose - prevDayBase) / prevDayBase) * 100 : 0;

      const price = intra?.meta?.regularMarketPrice ?? daily.meta.regularMarketPrice ?? closes.at(-1);
      const prev = intra?.meta?.chartPreviousClose ?? closes.at(-2) ?? price;
      const hv = hv30(closes);
      const opt = await atmIv(u.ticker, price, session);
      const em = await earningsMove(u.ticker, daily, todayStr);
      const ivSource = opt ? "options" : "proxy";
      const iv = opt ? opt.iv : hv * 1.1;
      const ivp = computeIvp(closes, iv);
      const daysToEarnings = (() => {
        const d = daysFromToday(u.earningsDate, todayStr);
        return d !== null && d >= 0 ? d : null;
      })();
      const changePct = prev ? ((price - prev) / prev) * 100 : 0;
      const high52 = daily.meta.fiftyTwoWeekHigh ?? Math.max(...closes);
      const low52 = daily.meta.fiftyTwoWeekLow ?? Math.min(...closes);
      const tech = {
        price, sma50: sma(closes, 50), sma200: sma(closes, 200), rsi: rsi14(closes),
      };
      const score = scoreStock({
        iv,
        hv,
        ivp,
        daysToEarnings,
        prevClose: prev,
        changePct,
        high52,
        low52,
        ivSource,
        vixChangePct,
        ...tech,
      });
      stocks.push({
        ticker: u.ticker, name: u.name, sector: u.sector, sectorSlug: u.sectorSlug, sectorRank: u.sectorRank,
        marketCap: u.marketCap,
        price: round(price), prevClose: round(prev), changePct: round(changePct),
        prevDayClose: round(prevDayClose), prevDayChangePct: round(prevDayChangePct),
        high52: round(high52), low52: round(low52),
        hv: round(hv, 1), iv: round(iv, 1), ivp, ivSource, ivDte: opt?.dte ?? null,
        ivHvRatio: round(iv / hv, 2), ivHvSpread: round(iv - hv, 1),
        rsi: round(tech.rsi, 1), sma50: round(tech.sma50), sma200: round(tech.sma200),
        earningsDate: u.earningsDate && daysToEarnings !== null ? u.earningsDate : null,
        earningsTime: u.earningsTime, daysToEarnings,
        avgEarningsMovePct: round(em.avg, 1), earningsMoveSamples: em.n,
        score: score.score, deltaScore: 0, band: score.band, breakdown: score.breakdown,
        daily: { t: daily.t.slice(-63), c: daily.c.slice(-63).map((x) => round(x)) },
        intraday: intra ? { t: intra.t, c: intra.c.map((x) => round(x)) } : null,
      });
      console.log(`  ${u.ticker.padEnd(6)} $${round(price)}  HV ${round(hv, 1)}  IV ${round(iv, 1)} (${ivSource})  earn ${daysToEarnings ?? "-"}  avgMove ${round(em.avg, 1) ?? "-"}%  score ${score.score} ${score.band}`);
    } catch (e) {
      console.warn(`  ${u.ticker}: skipped — ${e.message}`);
    }
    await sleep(250);
  }

  if (stocks.length < 20) {
    console.error(`Only ${stocks.length} tickers fetched; refusing to overwrite market.json`);
    process.exit(1);
  }

  stocks.sort((a, b) => b.score - a.score || a.ticker.localeCompare(b.ticker));

  // Compute 0.5-step ER Play score & update 60-day score history
  const erPlayScoreFor = (s) => {
    const avg = s.avgEarningsMovePct;
    const ratio = s.hv > 0 ? s.iv / s.hv : s.ivHvRatio || 1;
    const dte = s.daysToEarnings;
    const movePts = avg === null ? 1.0 : avg >= 8.0 ? 4.0 : avg >= 6.5 ? 3.5 : avg >= 5.0 ? 3.0 : avg >= 4.0 ? 2.5 : avg >= 3.0 ? 2.0 : avg >= 2.0 ? 1.5 : 1.0;
    const volPts = ratio >= 1.4 || ratio <= 0.7 ? 4.0 : ratio >= 1.25 || ratio <= 0.85 ? 3.5 : ratio >= 1.15 || ratio <= 0.9 ? 2.5 : ratio >= 1.08 || ratio <= 0.94 ? 1.5 : 1.0;
    const urgPts = dte === null ? 0.0 : dte === 0 ? 2.0 : dte === 1 ? 1.5 : dte === 2 ? 1.0 : dte === 3 ? 0.5 : 0.0;
    const liqPts = s.ivSource === "proxy" ? -0.5 : s.marketCap != null && s.marketCap >= 50e9 ? 0.5 : 0.0;
    return roundHalf(movePts + volPts + urgPts + liqPts);
  };

  let history = {};
  if (fs.existsSync(HISTORY_OUT)) {
    try { history = JSON.parse(fs.readFileSync(HISTORY_OUT, "utf8")) || {}; } catch { history = {}; }
  }
  for (const s of stocks) {
    const arr = Array.isArray(history[s.ticker]) ? history[s.ticker] : [];
    const prior = [...arr].reverse().find((pt) => pt.d < todayStr);
    s.deltaScore = prior ? roundHalf(s.score - prior.dodge) : 0;
    const erScore = erPlayScoreFor(s);
    const point = { d: todayStr, dodge: s.score, er: erScore, ...(s.daysToEarnings === 0 ? { ev: "ER" } : {}) };
    const idx = arr.findIndex((pt) => pt.d === todayStr);
    if (idx >= 0) arr[idx] = point; else arr.push(point);
    history[s.ticker] = arr.slice(-60);
  }
  fs.mkdirSync(path.dirname(HISTORY_OUT), { recursive: true });
  fs.writeFileSync(HISTORY_OUT, JSON.stringify(history) + "\n");

  // Deterministic Hot Picks (5 cards, decoupled from 7d earnings list)
  const AI_MEMORY = new Set(["NVDA", "AVGO", "MU", "AMD", "MSFT", "AMAT", "TSM", "ORCL"]);
  const ZERO_DTE = new Set(["SPY", "QQQ", "NVDA", "TSLA", "AAPL", "META", "AMZN", "MSFT"]);
  const tagFor = (s, reasonKey) => {
    if (AI_MEMORY.has(s.ticker)) return "ai_memory";
    if (reasonKey === "earnings_catalyst" || s.ivHvRatio >= 1.25) return "iv_crush";
    if (ZERO_DTE.has(s.ticker)) return "zero_dte";
    return "sector_rotation";
  };
  const hotPicks = [];
  const usedHot = new Set();
  const addHot = (s, reasonKey, customScore = null) => {
    if (!s || usedHot.has(s.ticker) || hotPicks.length >= 5) return;
    usedHot.add(s.ticker);
    hotPicks.push({
      ticker: s.ticker,
      reasonKey,
      tagKey: tagFor(s, reasonKey),
      score: customScore ?? s.score,
      deltaScore: s.deltaScore,
    });
  };

  // 1. Highest ER Play catalyst (0–7d)
  const topEr = [...stocks]
    .filter((s) => s.daysToEarnings !== null && s.daysToEarnings <= 7)
    .sort((a, b) => erPlayScoreFor(b) - erPlayScoreFor(a))[0];
  if (topEr) addHot(topEr, "earnings_catalyst", erPlayScoreFor(topEr));

  // 2. Highest IV/HV Skew outside 14d earnings
  const topSkew = [...stocks]
    .filter((s) => s.daysToEarnings === null || s.daysToEarnings > 14)
    .sort((a, b) => b.ivHvRatio - a.ivHvRatio)[0];
  addHot(topSkew, "iv_hv_skew");

  // 3. Highest IV Vol Spike among mega-caps (>= $100B)
  const topVol = [...stocks]
    .filter((s) => (s.marketCap ?? 0) >= 100e9)
    .sort((a, b) => b.iv - a.iv)[0];
  addHot(topVol, "vol_spike");

  // 4. Biggest Large-Cap Momentum Mover
  const topMover = [...stocks]
    .filter((s) => (s.marketCap ?? 0) >= 50e9)
    .sort((a, b) => Math.abs(b.prevDayChangePct) - Math.abs(a.prevDayChangePct))[0];
  addHot(topMover, "momentum_mover");

  // 5. Top Dodge-Risk Theta Pick
  const topTheta = stocks.find((s) => !usedHot.has(s.ticker) && s.band === "green");
  addHot(topTheta, "iv_hv_skew");

  const earnings7d = stocks
    .filter((s) => s.daysToEarnings !== null && s.daysToEarnings >= 0 && s.daysToEarnings <= 7)
    .sort((a, b) => a.daysToEarnings - b.daysToEarnings || (b.marketCap ?? 0) - (a.marketCap ?? 0))
    .map((s) => s.ticker);

  const largeCapMovers = stocks
    .filter((s) => (s.marketCap ?? 0) >= LARGE_CAP_MIN || s.sectorRank !== null)
    .sort((a, b) => Math.abs(b.prevDayChangePct) - Math.abs(a.prevDayChangePct))
    .slice(0, 10)
    .map((s) => s.ticker);

  const now = new Date();
  const payload = {
    generatedAt: now.toISOString(),
    generatedAtEt: new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", month: "short", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
    }).format(now) + " ET",
    etDate: todayStr,
    benchmarks: bench,
    sectors: SECTORS.map(({ slug, name }) => ({ slug, name })),
    sectorLeaders,
    earnings7d,
    largeCapMovers,
    hotPicks,
    stocks,
  };

  // Build-saver: skip write if nothing but timestamps changed
  const strip = (o) => JSON.stringify({ ...o, generatedAt: 0, generatedAtEt: 0 });
  if (fs.existsSync(OUT)) {
    try {
      if (strip(JSON.parse(fs.readFileSync(OUT, "utf8"))) === strip(payload)) {
        console.log("No data change — market.json untouched (build saved).");
        return;
      }
    } catch {}
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload) + "\n");
  console.log(`Wrote ${stocks.length} tickers → data/market.json`);
}

main().catch((e) => { console.error("Fatal:", e); process.exit(1); });
