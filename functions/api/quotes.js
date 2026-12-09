// Cloudflare Pages Function: GET /api/quotes
//   ?symbols=AAPL,MSFT,...   → batch live quotes  { asOf, source, quotes: { AAPL: { price, prev, changePct } } }
//   ?series=AAPL             → 1-day 5-minute series { symbol, prev, t:[], c:[] }
//
// Server-side proxy to Yahoo Finance's free public endpoints, so the browser never hits CORS.
// Free-plan friendly: a batch costs ≤ 3 subrequests (cookie, crumb, quote), well under the 50 limit.
// Edge-cached with Cache-Control: public, s-maxage=60, stale-while-revalidate=30.
// Plain ESM using only web-standard APIs, so the same file also runs under Node for local dev.

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=30";
const SYMBOL_RE = /^[A-Z0-9.\-^]{1,10}$/;
const MAX_SYMBOLS = 80;

function json(body, status = 200, cache = true) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cache ? CACHE_CONTROL : "no-store",
      "access-control-allow-origin": "*",
    },
  });
}

async function yahooCrumb() {
  const r1 = await fetch("https://fc.yahoo.com", { headers: { "User-Agent": UA }, redirect: "manual" });
  const cookie = (r1.headers.getSetCookie ? r1.headers.getSetCookie() : [])
    .map((c) => c.split(";")[0])
    .join("; ");
  if (!cookie) throw new Error("no cookie");
  const r2 = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", {
    headers: { "User-Agent": UA, Cookie: cookie },
  });
  if (!r2.ok) throw new Error(`crumb ${r2.status}`);
  const crumb = (await r2.text()).trim();
  if (!crumb || crumb.includes("<")) throw new Error("bad crumb");
  return { cookie, crumb };
}

async function batchQuote(symbols) {
  const { cookie, crumb } = await yahooCrumb();
  const url = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbols.join(","))}&crumb=${encodeURIComponent(crumb)}`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Cookie: cookie } });
  if (!res.ok) throw new Error(`quote ${res.status}`);
  const rows = (await res.json())?.quoteResponse?.result || [];
  const quotes = {};
  for (const q of rows) {
    const price = q.regularMarketPrice;
    const prev = q.regularMarketPreviousClose;
    if (typeof price !== "number" || typeof prev !== "number" || prev <= 0) continue;
    quotes[String(q.symbol).toUpperCase()] = {
      price,
      prev,
      changePct: typeof q.regularMarketChangePercent === "number" ? q.regularMarketChangePercent : ((price - prev) / prev) * 100,
      state: q.marketState || null,
    };
  }
  return quotes;
}

/** Fallback when the crumb flow is blocked: spark endpoint (no crumb), chunks of 20 symbols. */
async function sparkQuotes(symbols) {
  const quotes = {};
  for (let i = 0; i < symbols.length; i += 20) {
    const chunk = symbols.slice(i, i + 20);
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/spark?symbols=${encodeURIComponent(chunk.join(","))}&range=1d&interval=5m`,
      { headers: { "User-Agent": UA } }
    );
    if (!res.ok) continue;
    const j = await res.json();
    for (const [sym, v] of Object.entries(j || {})) {
      const closes = (v?.close || []).filter((x) => typeof x === "number");
      const prev = v?.chartPreviousClose ?? v?.previousClose;
      if (!closes.length || typeof prev !== "number" || prev <= 0) continue;
      const price = closes[closes.length - 1];
      quotes[sym.toUpperCase()] = { price, prev, changePct: ((price - prev) / prev) * 100, state: null };
    }
  }
  return quotes;
}

async function series(symbol) {
  const res = await fetch(
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m`,
    { headers: { "User-Agent": UA } }
  );
  if (!res.ok) throw new Error(`chart ${res.status}`);
  const r = (await res.json())?.chart?.result?.[0];
  if (!r) throw new Error("empty chart");
  const ts = r.timestamp || [];
  const cl = r.indicators?.quote?.[0]?.close || [];
  const t = [];
  const c = [];
  ts.forEach((x, i) => {
    if (typeof cl[i] === "number") {
      t.push(x);
      c.push(Math.round(cl[i] * 100) / 100);
    }
  });
  return { symbol, prev: r.meta?.chartPreviousClose ?? null, price: r.meta?.regularMarketPrice ?? null, t, c };
}

async function handle(url) {
  const seriesSym = url.searchParams.get("series");
  if (seriesSym) {
    const sym = seriesSym.toUpperCase();
    if (!SYMBOL_RE.test(sym)) return json({ error: "bad symbol" }, 400, false);
    return json({ asOf: Date.now(), ...(await series(sym)) });
  }

  const symbols = [
    ...new Set(
      (url.searchParams.get("symbols") || "")
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter((s) => SYMBOL_RE.test(s))
    ),
  ]
    .sort()
    .slice(0, MAX_SYMBOLS);
  if (!symbols.length) return json({ error: "symbols required" }, 400, false);

  let quotes = {};
  let source = "yahoo-quote";
  try {
    quotes = await batchQuote(symbols);
  } catch {
    /* fall through to spark */
  }
  if (Object.keys(quotes).length === 0) {
    source = "yahoo-spark";
    try {
      quotes = await sparkQuotes(symbols);
    } catch {
      /* handled below */
    }
  }
  if (Object.keys(quotes).length === 0) return json({ error: "upstream unavailable" }, 502, false);
  return json({ asOf: Date.now(), source, quotes });
}

export async function onRequestGet(context) {
  const request = context.request;
  const url = new URL(request.url);

  // Normalise cache key (sorted symbols) and use the edge cache when running on Cloudflare.
  const hasCache = typeof caches !== "undefined" && caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  if (hasCache) {
    const hit = await caches.default.match(cacheKey);
    if (hit) return hit;
  }

  let response;
  try {
    response = await handle(url);
  } catch {
    return json({ error: "upstream unavailable" }, 502, false);
  }

  if (hasCache && response.ok) {
    const put = caches.default.put(cacheKey, response.clone());
    if (context.waitUntil) context.waitUntil(put);
    else await put;
  }
  return response;
}
