import type { LiveQuote } from "./types";

const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

/**
 * Client-side live quote from Yahoo's free public chart endpoint (5m bars, 1 day).
 * Returns null on any failure (CORS, rate limit, offline) so callers fall back to the
 * GitHub Actions snapshot — the UI never shows blanks.
 */
export async function fetchLiveQuote(symbol: string, timeoutMs = 6000): Promise<LiveQuote | null> {
  for (const host of HOSTS) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(
        `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m`,
        { signal: ctrl.signal }
      );
      clearTimeout(timer);
      if (!res.ok) continue;
      const r = (await res.json())?.chart?.result?.[0];
      const price = r?.meta?.regularMarketPrice;
      const prev = r?.meta?.chartPreviousClose;
      if (typeof price !== "number" || typeof prev !== "number" || prev <= 0) continue;
      const ts: number[] = r.timestamp || [];
      const cl: (number | null)[] = r.indicators?.quote?.[0]?.close || [];
      const t: number[] = [];
      const c: number[] = [];
      ts.forEach((x, i) => {
        const v = cl[i];
        if (typeof v === "number") {
          t.push(x);
          c.push(v);
        }
      });
      return { price, prev, changePct: ((price - prev) / prev) * 100, t, c, asOf: Date.now() };
    } catch {
      /* try next host */
    }
  }
  return null;
}

/** Run async jobs with bounded concurrency. */
export async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}
