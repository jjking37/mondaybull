# MondayBull — S&P 500 Sector Leaders & 14-Day Earnings Radar
*Disciplined Theta, Zero Landmines.*

Static Next.js site (Cloudflare Pages) + GitHub Actions data pipeline for `mondaybull.com`. $0 recurring cost.

- `npm run update-data` — builds the ~50-ticker universe (Top 3 per GICS sector + S&P 500 earnings ≤ 14 days) and writes `data/market.json` (skipped if unchanged).
- `npm run build` — static export to `out/` (Cloudflare Pages: build `npm run build`, output `out`).
- Scoring rubric: `lib/scoring.mjs`. Live browser quotes: `lib/live.ts` (falls back to snapshot).
- Workflow: `.github/workflows/update-market.yml` (07:00 AM ET weekdays, ET-guarded, commits only on data change).

## Live quotes (Cloudflare Pages Function)
`functions/api/quotes.js` serves `/api/quotes?symbols=A,B,…` (batch) and `/api/quotes?series=SYM` (1D 5-min series) from Yahoo's free public endpoints,
cached with `Cache-Control: public, s-maxage=60, stale-while-revalidate=30`. The UI falls back to the snapshot in `data/market.json` if it fails.
Local dev: `npm run dev:api` (port 8788) alongside `npm run dev` (rewrites `/api/*` to it).

Optional env: `NEXT_PUBLIC_SIGNUP_ENDPOINT` (email form POST URL), `NEXT_PUBLIC_AFFILIATE_URL`, `NEXT_PUBLIC_ADSENSE_CLIENT_ID`, `NEXT_PUBLIC_SITE_URL`.
