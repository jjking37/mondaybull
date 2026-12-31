// Transparent 0.0–10.0 (0.5-step) trade-suitability score for premium sellers.
// Shared by the data pipeline (Node) and the browser.

export const BANDS = {
  green: { min: 7, label: "Suitable to Trade" },
  yellow: { min: 3, label: "Uncertain" },
  red: { min: 0, label: "Not Recommended" },
};

export const roundHalf = (n) => Math.round(Math.max(0, Math.min(10, n)) * 2) / 2;

export function bandFor(score) {
  return score >= 7 ? "green" : score >= 3 ? "yellow" : "red";
}

/**
 * Dodge-Risk 0.0–10.0 (0.5 step):
 * - Volatility Edge   0.0..4.0  by IV/HV ratio
 * - Earnings Safety  -3.0..3.0  >21d→3.0, 15..21d→2.5, 0..14d→-3.0 (total capped at 2.0)
 * - Trend & Support   0.0..3.0  SMA50 (+1.0), SMA200 (+1.0), RSI(14) (+1.0 / +0.5)
 * - Liquidity Mod    -0.5..0.5  +0.5 options & >=$100B cap, 0 options, -0.5 proxy
 */
export function scoreStock({ iv, hv, daysToEarnings, price, sma50, sma200, rsi, ivSource = "options", marketCap = null }) {
  const breakdown = [];

  // 1. Volatility edge (0.0..4.0 in 0.5 steps)
  const ratio = hv > 0 ? iv / hv : 1;
  const vol =
    ratio >= 1.35 ? 4.0
    : ratio >= 1.25 ? 3.5
    : ratio >= 1.15 ? 3.0
    : ratio >= 1.05 ? 2.5
    : ratio >= 1.0 ? 2.0
    : ratio >= 0.92 ? 1.5
    : ratio >= 0.85 ? 1.0
    : ratio >= 0.75 ? 0.5
    : 0.0;
  breakdown.push({
    key: "volatility",
    label: "Volatility Edge",
    points: vol,
    max: 4,
    note: `IV/HV = ${ratio.toFixed(2)} (IV ${iv.toFixed(1)}% vs HV ${hv.toFixed(1)}%) — ${
      ratio >= 1.15 ? "options are rich vs realized movement" : ratio >= 1 ? "modest premium over realized vol" : "premium is thin vs realized vol"
    }`,
  });

  // 2. Earnings safety (-3.0..3.0)
  const imminent = daysToEarnings !== null && daysToEarnings >= 0 && daysToEarnings <= 14;
  const earn = imminent ? -3.0 : daysToEarnings !== null && daysToEarnings <= 21 ? 2.5 : 3.0;
  breakdown.push({
    key: "earnings",
    label: "Earnings Safety",
    points: earn,
    max: 3,
    note: imminent
      ? `Earnings in ${daysToEarnings}d — binary gap risk inside the 14-day window (−3.0, score capped at 2.0)`
      : daysToEarnings === null
      ? "No earnings in the next 14 days"
      : `Earnings in ${daysToEarnings}d — outside the 14-day danger zone`,
  });

  // 3. Trend & support (0.0..3.0)
  const above50 = sma50 != null && price > sma50;
  const above200 = sma200 != null && price > sma200;
  const rsiSweet = rsi != null && rsi >= 38 && rsi <= 65;
  const rsiOk = rsi != null && ((rsi >= 32 && rsi < 38) || (rsi > 65 && rsi <= 72));
  const knife = sma200 != null && price < sma200 && rsi != null && rsi < 32;
  const rsiPts = rsiSweet ? 1.0 : rsiOk ? 0.5 : 0.0;
  const trend = knife ? 0.0 : (above50 ? 1.0 : 0.0) + (above200 ? 1.0 : 0.0) + rsiPts;
  breakdown.push({
    key: "trend",
    label: "Trend & Support",
    points: trend,
    max: 3,
    note: knife
      ? `Falling knife: below 200-day SMA with RSI ${rsi.toFixed(0)} (<32)`
      : `${above50 ? "Above" : "Below"} 50d SMA, ${above200 ? "above" : "below"} 200d SMA, RSI ${rsi != null ? rsi.toFixed(0) : "n/a"}`,
  });

  // 4. Liquidity / Spread modifier (-0.5..+0.5)
  const liq = ivSource === "proxy" ? -0.5 : marketCap != null && marketCap >= 100e9 ? 0.5 : 0.0;
  breakdown.push({
    key: "liquidity",
    label: "Liquidity / Spread",
    points: liq,
    max: 0.5,
    note:
      ivSource === "proxy"
        ? "Options chain proxy used (−0.5)"
        : liq > 0
        ? "Mega-cap live options chain (≥$100B, +0.5)"
        : "Standard live options chain (0.0)",
  });

  let score = roundHalf(vol + earn + trend + liq);
  if (imminent) score = Math.min(score, 2.0);
  return { score, band: bandFor(score), breakdown };
}
