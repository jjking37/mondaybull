import type { LiveSeries } from "./types";

export interface QuotesResponse {
  asOf: number;
  source: string;
  quotes: Record<string, { price: number; prev: number; changePct: number; state?: string | null }>;
}

/**
 * Batch live quotes through our Cloudflare Pages Function (/api/quotes) — same-origin, so no CORS.
 * Returns null on any failure so callers fall back to the GitHub Actions snapshot.
 */
export async function fetchLiveQuotes(symbols: string[], timeoutMs = 8000): Promise<QuotesResponse | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(`/api/quotes?symbols=${encodeURIComponent([...symbols].sort().join(","))}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const j = (await res.json()) as QuotesResponse;
    return j && j.quotes && Object.keys(j.quotes).length > 0 ? j : null;
  } catch {
    return null;
  }
}

/** 1-day 5-minute series for the selected ticker (for the live 1D chart). */
export async function fetchLiveSeries(symbol: string, timeoutMs = 8000): Promise<LiveSeries | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(`/api/quotes?series=${encodeURIComponent(symbol)}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const j = await res.json();
    return Array.isArray(j?.c) && j.c.length > 5 ? { t: j.t, c: j.c } : null;
  } catch {
    return null;
  }
}
