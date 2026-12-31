import type { BreakdownItem, Stock } from "./types";
import type { Locale } from "./i18n";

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

const roundHalf = (n: number) => Math.round(Math.max(0, Math.min(10, n)) * 2) / 2;

export function formatEarningsTiming(raw: string | null): "BMO" | "AMC" | "TBD" {
  if (!raw) return "TBD";
  const lower = raw.toLowerCase();
  if (lower.includes("pre") || lower.includes("bmo")) return "BMO";
  if (lower.includes("after") || lower.includes("amc")) return "AMC";
  return "TBD";
}

/** 1-day 1-sigma implied move proxy derived from ATM IV (%). Always labeled "Est." in UI. */
export function estimateImpliedMovePct(ivPct: number): number {
  return Math.round((ivPct / Math.sqrt(252)) * 10) / 10;
}

/**
 * ER Play (0.0–10.0, 0.5-step) earnings-trading score:
 * - Historical Elasticity (Avg Move): 0.0–4.0 pts
 * - Volatility Mismatch (IV / HV30):  0.0–4.0 pts
 * - Countdown Urgency:                0.0–2.0 pts
 * - Liquidity / Spread Modifier:     -0.5..+0.5 pts
 */
export function scoreErPlay(stock: Stock, locale: Locale = "en"): ErPlayResult {
  const avgMove = stock.avgEarningsMovePct;
  const ratio = stock.hv > 0 ? stock.iv / stock.hv : stock.ivHvRatio || 1;
  const dte = stock.daysToEarnings;

  const movePts =
    avgMove === null
      ? 1.0
      : avgMove >= 8.0
      ? 4.0
      : avgMove >= 6.5
      ? 3.5
      : avgMove >= 5.0
      ? 3.0
      : avgMove >= 4.0
      ? 2.5
      : avgMove >= 3.0
      ? 2.0
      : avgMove >= 2.0
      ? 1.5
      : 1.0;

  const volPts =
    ratio >= 1.4 || ratio <= 0.7
      ? 4.0
      : ratio >= 1.25 || ratio <= 0.85
      ? 3.5
      : ratio >= 1.15 || ratio <= 0.9
      ? 2.5
      : ratio >= 1.08 || ratio <= 0.94
      ? 1.5
      : 1.0;

  const urgencyPts =
    dte === null
      ? 0.0
      : dte === 0
      ? 2.0
      : dte === 1
      ? 1.5
      : dte === 2
      ? 1.0
      : dte === 3
      ? 0.5
      : 0.0;

  const liqPts =
    stock.ivSource === "proxy"
      ? -0.5
      : stock.marketCap != null && stock.marketCap >= 50e9
      ? 0.5
      : 0.0;

  const score = roundHalf(movePts + volPts + urgencyPts + liqPts);

  let strategy: ErPlayResult["strategy"];
  if (ratio >= 1.25) {
    strategy = {
      key: "seller",
      shortLabel: locale === "zh" ? "卖方" : "IV Crush",
      fullLabel: "IV Crush / 卖方",
      pillClass: "bg-amber-400/15 text-amber-300 ring-amber-400/40",
      scoreColor: "text-amber-300",
    };
  } else if (ratio <= 0.85 && (avgMove ?? 0) >= 5) {
    strategy = {
      key: "buyer",
      shortLabel: locale === "zh" ? "赌突破" : "Breakout",
      fullLabel: "Breakout / 赌突破",
      pillClass: "bg-emerald-400/15 text-emerald-300 ring-emerald-400/40",
      scoreColor: "text-emerald-300",
    };
  } else {
    strategy = {
      key: "neutral",
      shortLabel: locale === "zh" ? "观望" : "Chop",
      fullLabel: "Chop / 观望",
      pillClass: "bg-zinc-800 text-zinc-300 ring-zinc-700",
      scoreColor: "text-zinc-300",
    };
  }

  const breakdown: BreakdownItem[] = [
    {
      key: "avg_move",
      label: locale === "zh" ? "历史弹性 (Avg Move)" : "Avg Earnings Move",
      points: movePts,
      max: 4,
      note:
        avgMove !== null
          ? locale === "zh"
            ? `历史财报日平均振幅 ±${avgMove.toFixed(1)}%`
            : `Historical Avg ±${avgMove.toFixed(1)}% move`
          : locale === "zh"
          ? "暂无历史财报振幅数据（默认 1.0 分）"
          : "No historical earnings move data (default 1.0 pt)",
    },
    {
      key: "iv_hv_mismatch",
      label: locale === "zh" ? "波动率错配 (IV/HV30)" : "IV / HV30 Mismatch",
      points: volPts,
      max: 4,
      note:
        ratio >= 1.25
          ? locale === "zh"
            ? `IV/HV = ${ratio.toFixed(2)} (≥1.25) — 溢价高企，适合卖方 IV Crush`
            : `IV/HV = ${ratio.toFixed(2)} (≥1.25) — rich premium, prime for IV Crush`
          : ratio <= 0.85
          ? locale === "zh"
            ? `IV/HV = ${ratio.toFixed(2)} (≤0.85) — 期权便宜，适合买方赌突破`
            : `IV/HV = ${ratio.toFixed(2)} (≤0.85) — cheap options vs realized vol`
          : locale === "zh"
          ? `IV/HV = ${ratio.toFixed(2)} (0.85–1.25) — 波动率定价中性`
          : `IV/HV = ${ratio.toFixed(2)} (0.85–1.25) — fairly priced volatility`,
    },
    {
      key: "urgency",
      label: locale === "zh" ? "倒计时紧迫度" : "Countdown Urgency",
      points: urgencyPts,
      max: 2,
      note:
        dte === null
          ? locale === "zh"
            ? "暂无财报日期"
            : "No earnings date"
          : dte <= 1
          ? locale === "zh"
            ? `${dte === 0 ? "今日" : "1天后"}发布财报 — 最高催化窗口`
            : `Earnings ${dte === 0 ? "today" : "in 1d"} — peak event catalyst`
          : dte <= 3
          ? locale === "zh"
            ? `${dte}天后发布财报 — 临近催化`
            : `Earnings in ${dte}d — near-term catalyst`
          : locale === "zh"
          ? `${dte}天后发布财报 — 4–7天窗口`
          : `Earnings in ${dte}d — 4–7 days out`,
    },
    {
      key: "liquidity",
      label: locale === "zh" ? "流动性 / 价差修正" : "Liquidity / Spread",
      points: liqPts,
      max: 0.5,
      note:
        stock.ivSource === "proxy"
          ? locale === "zh"
            ? "使用 IV 代理估算（−0.5）"
            : "Proxy IV used (−0.5)"
          : liqPts > 0
          ? locale === "zh"
            ? "大盘高流动性期权链（≥$50B，+0.5）"
            : "Liquid large-cap options chain (≥$50B, +0.5)"
          : locale === "zh"
          ? "标准期权链（0.0）"
          : "Standard options chain (0.0)",
    },
  ];

  return { score, strategy, breakdown };
}
