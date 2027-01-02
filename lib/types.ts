export type Band = "green" | "yellow" | "red";

export interface BreakdownItem {
  key: string;
  label: string;
  points: number;
  max: number;
  note: string;
}

export interface Stock {
  ticker: string;
  name: string;
  sector: string;
  sectorSlug: string;
  sectorRank: number | null;
  marketCap: number | null;
  price: number;
  prevClose: number;
  changePct: number;
  prevDayClose: number;
  prevDayChangePct: number;
  high52: number;
  low52: number;
  hv: number;
  iv: number;
  ivp: number; // 0..100 1-year HV30 percentile (IVP proxy)
  ivSource: "options" | "proxy";
  ivDte: number | null;
  ivHvRatio: number;
  ivHvSpread: number;
  rsi: number | null;
  sma50: number | null;
  sma200: number | null;
  earningsDate: string | null;
  earningsTime: string | null;
  daysToEarnings: number | null;
  avgEarningsMovePct: number | null; // mean |earnings-day gap| over recent quarters
  earningsMoveSamples: number;
  score: number;
  deltaScore: number;
  band: Band;
  breakdown: BreakdownItem[];
  daily: { t: number[]; c: number[] };
  intraday: { t: number[]; c: number[] } | null;
}

export interface SectorLeaderGroup {
  slug: string;
  name: string;
  tickers: string[];
}

export interface HotPickItem {
  ticker: string;
  reasonKey: "earnings_catalyst" | "vol_spike" | "iv_hv_skew" | "momentum_mover";
  tagKey: "ai_memory" | "zero_dte" | "iv_crush" | "sector_rotation";
  score: number;
  deltaScore: number;
}

export interface ScoreHistoryPoint {
  d: string; // YYYY-MM-DD (ET)
  dodge: number;
  er: number;
  ev?: "ER";
}

export interface MarketData {
  generatedAt: string;
  generatedAtEt: string;
  etDate: string;
  benchmarks: Record<string, { price: number; changePct: number }>;
  sectors: { slug: string; name: string }[];
  sectorLeaders: SectorLeaderGroup[];
  earnings7d: string[];
  largeCapMovers: string[];
  hotPicks: HotPickItem[];
  stocks: Stock[];
}

export interface LiveQuote {
  price: number;
  prev: number;
  changePct: number;
}

export interface LiveSeries {
  t: number[];
  c: number[];
}
