// Strict 0.0–10.0 (0.5-step) trade-suitability score for options sellers.
// Max raw score = 10.0 (no overflow bonus); explicit risk penalties deduct from score.

export const BANDS = {
  green: { min: 8, label: "Favorable Setup" },
  yellow: { min: 5, label: "Mixed Setup" },
  red: { min: 0, label: "High Risk" },
};

export const roundHalf = (n) => Math.round(Math.max(0, Math.min(10, n)) * 2) / 2;

export function bandFor(score) {
  return score >= 8.0 ? "green" : score >= 5.0 ? "yellow" : "red";
}

/**
 * Strict 0.0–10.0 (0.5 step):
 * Positive Factors (Max 10.0):
 *  - Volatility Edge   0.0..4.0  requires BOTH IV/HV premium AND elevated IVP (and IV >= 25% for full 4.0)
 *  - Earnings Safety   0.0..3.0  >21d→3.0, 15..21d→2.0, 0..14d→0.0 (and total capped at 2.0)
 *  - Trend & Entry     0.0..3.0  uptrend + pullback/support entry (not overextended)
 * Explicit Penalties (Deductions):
 *  - 52W High Chase   -0.5 / -1.0 if in top 85%–92%+ of 52W range
 *  - Low Abs. Premium -0.5 / -1.0 if ATM IV < 25% / < 20%
 *  - Liquidity / Proxy -0.5 if proxy IV used (0 bonus for mega-cap)
 *  - Macro / Breakdown -0.5 if VIX spikes > +6% or price breaks below SMA50 (-2%+)
 */
export function scoreStock({
  iv,
  hv,
  ivp = 50,
  daysToEarnings,
  price,
  prevClose,
  changePct = 0,
  high52,
  low52,
  sma50,
  sma200,
  rsi,
  ivSource = "options",
  vixChangePct = 0,
}) {
  const breakdown = [];
  const ratio = hv > 0 ? iv / hv : 1;

  // 1. Volatility Edge (0.0..4.0)
  let vol = 0.0;
  if (iv >= 25 && ratio >= 1.35 && ivp >= 75) vol = 4.0;
  else if (iv >= 25 && ratio >= 1.25 && ivp >= 60) vol = 3.5;
  else if (ratio >= 1.15 && ivp >= 45) vol = 3.0;
  else if (ratio >= 1.05 && ivp >= 30) vol = 2.0;
  else if (ratio >= 0.95) vol = 1.5;
  else if (ratio >= 0.85) vol = 1.0;
  else if (ratio >= 0.75) vol = 0.5;

  breakdown.push({
    key: "volatility",
    label: "Volatility Edge",
    points: vol,
    max: 4,
    note: `IV ${iv.toFixed(1)}% vs HV ${hv.toFixed(1)}% (×${ratio.toFixed(2)}), IVP ${Math.round(ivp)}%`,
  });

  // 2. Earnings Safety (0.0..3.0)
  const imminent = daysToEarnings !== null && daysToEarnings >= 0 && daysToEarnings <= 14;
  const earn = imminent ? 0.0 : daysToEarnings !== null && daysToEarnings <= 21 ? 2.0 : 3.0;
  breakdown.push({
    key: "earnings",
    label: "Earnings Safety",
    points: earn,
    max: 3,
    note: imminent
      ? `Earnings in ${daysToEarnings}d — binary gap risk (0/3, score capped at 2.0)`
      : daysToEarnings === null
      ? "No earnings scheduled in next 14 days"
      : `Earnings in ${daysToEarnings}d — outside 14-day danger zone`,
  });

  // 3. Trend & Entry Location (0.0..3.0)
  const above200 = sma200 != null && price > sma200;
  const above50 = sma50 != null && price > sma50;
  const nearSma50 = sma50 != null && Math.abs((price - sma50) / sma50) <= 0.03;
  const knife = sma200 != null && price < sma200 && rsi != null && rsi < 35;

  let trend = 0.0;
  if (!knife) {
    if (above200) trend += 1.0;
    if (above50) trend += 0.5;
    if (above200 && ((rsi != null && rsi >= 35 && rsi <= 52) || nearSma50)) {
      trend += 1.5;
    } else if (above200 && rsi != null && rsi > 52 && rsi <= 62) {
      trend += 1.0;
    } else if (rsi != null && rsi >= 35 && rsi <= 68) {
      trend += 0.5;
    }
  }
  trend = Math.min(3.0, trend);
  breakdown.push({
    key: "trend",
    label: "Trend & Entry Location",
    points: trend,
    max: 3,
    note: knife
      ? `Falling knife: below 200d SMA with RSI ${rsi.toFixed(0)}`
      : `${above200 ? "Above" : "Below"} 200d SMA, ${nearSma50 ? "near 50d support" : above50 ? "above 50d SMA" : "below 50d SMA"}, RSI ${rsi != null ? rsi.toFixed(0) : "n/a"}`,
  });

  // --- Explicit Risk Penalties ---
  let penalties = 0;

  // Penalty A: 52-Week High Chase Risk
  const rangePos = high52 > low52 ? ((price - low52) / (high52 - low52)) * 100 : 50;
  if (rangePos >= 92) {
    penalties -= 1.0;
    breakdown.push({
      key: "chase_risk",
      label: "52W High Chase Risk",
      points: -1.0,
      max: 0,
      note: `At ${Math.round(rangePos)}% of 52-week range — extended near highs`,
    });
  } else if (rangePos >= 85) {
    penalties -= 0.5;
    breakdown.push({
      key: "chase_risk",
      label: "52W High Chase Risk",
      points: -0.5,
      max: 0,
      note: `At ${Math.round(rangePos)}% of 52-week range — limited upside cushion`,
    });
  }

  // Penalty B: Low Absolute Premium
  if (iv < 20) {
    penalties -= 1.0;
    breakdown.push({
      key: "low_premium",
      label: "Low Absolute Premium",
      points: -1.0,
      max: 0,
      note: `ATM IV ${iv.toFixed(1)}% (<20%) — thin option credit for risk taken`,
    });
  } else if (iv < 25) {
    penalties -= 0.5;
    breakdown.push({
      key: "low_premium",
      label: "Low Absolute Premium",
      points: -0.5,
      max: 0,
      note: `ATM IV ${iv.toFixed(1)}% (<25%) — modest option credit`,
    });
  }

  // Penalty C: Proxy IV / Liquidity Penalty (0 bonus for mega-cap)
  if (ivSource === "proxy") {
    penalties -= 0.5;
    breakdown.push({
      key: "liquidity",
      label: "Liquidity / Proxy IV",
      points: -0.5,
      max: 0,
      note: "Live options chain unavailable — using HV proxy",
    });
  }

  // Penalty D: Macro VIX spike or SMA50 breakdown
  const dayDrop = changePct || (prevClose ? ((price - prevClose) / prevClose) * 100 : 0);
  if (vixChangePct > 6 || (sma50 != null && price < sma50 && dayDrop <= -2.0)) {
    penalties -= 0.5;
    breakdown.push({
      key: "macro_breakdown",
      label: "Macro / Breakdown Risk",
      points: -0.5,
      max: 0,
      note: vixChangePct > 6 ? `VIX spike (+${vixChangePct.toFixed(1)}%)` : "Breakdown below 50d SMA",
    });
  }

  let score = roundHalf(vol + earn + trend + penalties);
  if (imminent) score = Math.min(score, 2.0);
  return { score, band: bandFor(score), breakdown };
}
