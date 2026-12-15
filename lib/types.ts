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

export interface MarketData {
  generatedAt: string;
  generatedAtEt: string;
  etDate: string;
  benchmarks: Record<string, { price: number; changePct: number }>;
  sectors: { slug: string; name: string }[];
  sectorLeaders: SectorLeaderGroup[];
  earnings7d: string[];
  largeCapMovers: string[];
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
