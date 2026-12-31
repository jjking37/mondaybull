import type { BreakdownItem, Stock } from "./types";

export type ErStrategyKey = "seller" | "buyer" | "neutral";

export interface ErPlayResult {
  score: number;
  strategy: {
    key: ErStrategyKey;
    shortLabel: string;
    fullLabel: string;
    pillClass: string;
    scoreColor: string;
  };
  breakdown: BreakdownItem[];
}

/**
 * ER Play (0–10) earnings-trading score, independent of the Dodge-Risk score:
 * - Historical Elasticity (Avg Move): 0–4 pts (>=8% -> 4, >=5% -> 3, >=3% -> 2, <3% -> 1)
 * - Volatility Mismatch (IV / HV30):  0–4 pts (>=1.25 or <=0.85 -> 4, 1.12..1.25 or 0.85..0.92 -> 2, else 1)
 * - Countdown Urgency:                0–2 pts (0–1d -> 2, 2–3d -> 1, 4–7d -> 0)
 */
export function scoreErPlay(stock: Stock): ErPlayResult {
  const avgMove = stock.avgEarningsMovePct;
  const ratio = stock.hv > 0 ? stock.iv / stock.hv : stock.ivHvRatio || 1;
  const dte = stock.daysToEarnings;

  // 1. Avg Move (max 4)
  const movePts =
    avgMove === null ? 1 : avgMove >= 8 ? 4 : avgMove >= 5 ? 3 : avgMove >= 3 ? 2 : 1;

  // 2. IV / HV30 Mismatch (max 4)
  const volPts =
    ratio >= 1.25 || ratio <= 0.85
      ? 4
      : ratio >= 1.12 || ratio <= 0.92
      ? 2
      : 1;

  // 3. Countdown Urgency (max 2)
  const urgencyPts =
    dte !== null && dte <= 1 ? 2 : dte !== null && dte <= 3 ? 1 : 0;

  const score = Math.max(0, Math.min(10, movePts + volPts + urgencyPts));

  // Strategy tag
  let strategy: ErPlayResult["strategy"];
  if (ratio >= 1.25) {
    strategy = {
      key: "seller",
      shortLabel: "卖方",
      fullLabel: "IV Crush / 卖方",
      pillClass: "bg-amber-400/15 text-amber-300 ring-amber-400/40",
      scoreColor: "text-amber-300",
    };
  } else if (ratio <= 0.85 && (avgMove ?? 0) >= 5) {
    strategy = {
      key: "buyer",
      shortLabel: "买方",
      fullLabel: "Lotto / 买方",
      pillClass: "bg-emerald-400/15 text-emerald-300 ring-emerald-400/40",
      scoreColor: "text-emerald-300",
    };
  } else {
    strategy = {
      key: "neutral",
      shortLabel: "观望",
      fullLabel: "Neutral / 观望",
      pillClass: "bg-zinc-800 text-zinc-300 ring-zinc-700",
      scoreColor: "text-zinc-300",
    };
  }

  const breakdown: BreakdownItem[] = [
    {
      key: "avg_move",
      label: "Avg Earnings Move",
      points: movePts,
      max: 4,
      note:
        avgMove !== null
          ? `Historical Avg ±${avgMove.toFixed(1)}% move (${movePts === 4 ? "high" : movePts === 3 ? "solid" : "moderate/low"} elasticity)`
          : "No historical earnings move data (default 1 pt)",
    },
    {
      key: "iv_hv_mismatch",
      label: "IV / HV30 Mismatch",
      points: volPts,
      max: 4,
      note:
        ratio >= 1.25
          ? `IV/HV = ${ratio.toFixed(2)} (≥1.25) — rich option premium, prime for IV Crush`
          : ratio <= 0.85
          ? `IV/HV = ${ratio.toFixed(2)} (≤0.85) — cheap options vs realized vol, favors buyers`
          : `IV/HV = ${ratio.toFixed(2)} (0.85–1.25) — fairly priced volatility`,
    },
    {
      key: "urgency",
      label: "Countdown Urgency",
      points: urgencyPts,
      max: 2,
      note:
        dte === null
          ? "No earnings date"
          : dte <= 1
          ? `Earnings ${dte === 0 ? "today" : "in 1d"} — peak event catalyst`
          : dte <= 3
          ? `Earnings in ${dte}d — near-term catalyst`
          : `Earnings in ${dte}d — 4–7 days out`,
    },
  ];

  return { score, strategy, breakdown };
}
