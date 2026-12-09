// Transparent 0–10 trade-suitability score for premium sellers.
// Shared by the data pipeline (Node) and the browser (re-scoring is not needed, but kept pure/importable).

export const BANDS = {
  green: { min: 7, label: "Suitable to Trade" },
  yellow: { min: 3, label: "Uncertain" },
  red: { min: 0, label: "Not Recommended" },
};

export function bandFor(score) {
  return score >= 7 ? "green" : score >= 3 ? "yellow" : "red";
}

/**
 * Inputs: iv (%), hv (%), daysToEarnings (null = none scheduled in the window), price, sma50, sma200, rsi
 *
 * Volatility Edge   0..4  by IV/HV ratio: ≥1.30→4, ≥1.15→3, ≥1.00→2, ≥0.90→1, else 0
 * Earnings Safety   0..3  >14d or none → +3 ; 0–14d → −3 (binary gap risk) and total capped at 2
 * Trend & Support   0..3  +1 price>SMA50, +1 price>SMA200, +1 RSI in 35–68;
 *                         "falling knife" (price<SMA200 and RSI<35) forces 0
 */
export function scoreStock({ iv, hv, daysToEarnings, price, sma50, sma200, rsi }) {
  const breakdown = [];

  // Volatility edge
  const ratio = hv > 0 ? iv / hv : 1;
  const vol = ratio >= 1.3 ? 4 : ratio >= 1.15 ? 3 : ratio >= 1.0 ? 2 : ratio >= 0.9 ? 1 : 0;
  breakdown.push({
    key: "volatility", label: "Volatility Edge", points: vol, max: 4,
    note: `IV/HV = ${ratio.toFixed(2)} (IV ${iv.toFixed(1)}% vs HV ${hv.toFixed(1)}%) — ${
      ratio >= 1.15 ? "options are rich vs realized movement" : ratio >= 1 ? "modest premium over realized vol" : "premium is thin vs realized vol"
    }`,
  });

  // Earnings safety
  const imminent = daysToEarnings !== null && daysToEarnings >= 0 && daysToEarnings <= 14;
  const earn = imminent ? -3 : 3;
  breakdown.push({
    key: "earnings", label: "Earnings Safety", points: earn, max: 3,
    note: imminent
      ? `Earnings in ${daysToEarnings}d — binary gap risk inside the 14-day window (−3, score capped at 2)`
      : daysToEarnings === null ? "No earnings in the next 14 days" : `Earnings in ${daysToEarnings}d — outside the 14-day danger zone`,
  });

  // Trend & support
  const above50 = sma50 != null && price > sma50;
  const above200 = sma200 != null && price > sma200;
  const rsiOk = rsi != null && rsi >= 35 && rsi <= 68;
  const knife = sma200 != null && price < sma200 && rsi != null && rsi < 35;
  const trend = knife ? 0 : (above50 ? 1 : 0) + (above200 ? 1 : 0) + (rsiOk ? 1 : 0);
  breakdown.push({
    key: "trend", label: "Trend & Support", points: trend, max: 3,
    note: knife
      ? `Falling knife: below 200-day SMA with RSI ${rsi.toFixed(0)} (<35)`
      : `${above50 ? "Above" : "Below"} 50d SMA, ${above200 ? "above" : "below"} 200d SMA, RSI ${rsi != null ? rsi.toFixed(0) : "n/a"} (${rsiOk ? "balanced" : "stretched"})`,
  });

  let score = vol + earn + trend;
  if (imminent) score = Math.min(score, 2);
  score = Math.max(0, Math.min(10, score));
  return { score, band: bandFor(score), breakdown };
}
