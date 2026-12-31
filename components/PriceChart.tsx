"use client";

import { useMemo, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";

type Range = "1D" | "1M" | "3M";

interface Props {
  intraday: { t: number[]; c: number[] } | null;
  daily: { t: number[]; c: number[] };
  prevClose: number;
}

const W = 640;
const H = 220;
const PAD = { l: 8, r: 52, t: 10, b: 20 };

export function PriceChart({ intraday, daily, prevClose }: Props) {
  const [range, setRange] = useState<Range>(intraday && intraday.c.length > 5 ? "1D" : "1M");
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const series = useMemo(() => {
    if (range === "1D" && intraday && intraday.c.length > 1) return intraday;
    if (range === "1M") return { t: daily.t.slice(-21), c: daily.c.slice(-21) };
    if (range === "3M") return daily;
    return { t: daily.t.slice(-21), c: daily.c.slice(-21) };
  }, [range, intraday, daily]);

  const { c, t } = series;
  const base = range === "1D" ? prevClose : c[0];
  const min = Math.min(...c, base);
  const max = Math.max(...c, base);
  const span = max - min || 1;
  const x = (i: number) => PAD.l + (i / Math.max(c.length - 1, 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - min) / span) * (H - PAD.t - PAD.b);
  const last = c[c.length - 1];
  const up = last >= base;
  const color = up ? "#34d399" : "#fb7185";
  const line = c.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const area = `${line}L${x(c.length - 1).toFixed(1)},${H - PAD.b}L${x(0).toFixed(1)},${H - PAD.b}Z`;

  const onMove = (e: React.PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (c.length - 1));
    setHover(Math.max(0, Math.min(c.length - 1, i)));
  };

  const fmtT = (ts: number) => {
    const d = new Date(ts * 1000);
    return range === "1D"
      ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET"
      : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
  };

  const chg = ((last - base) / base) * 100;
  const hv = hover !== null ? hover : null;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5">
          {(["1D", "1M", "3M"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => {
                setRange(r);
                trackEvent("tool_use", {
                  tool_name: "price_chart",
                  action: `range_${r}`,
                  source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
                });
              }}
              className={`cursor-pointer rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                range === r ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="font-mono text-xs text-zinc-400">
          {hv !== null ? (
            <>
              <span className="text-zinc-200">${c[hv].toFixed(2)}</span> · {fmtT(t[hv])}
            </>
          ) : (
            <span className={up ? "text-emerald-400" : "text-rose-400"}>
              {chg >= 0 ? "+" : ""}
              {chg.toFixed(2)}% {range}
            </span>
          )}
        </div>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Price chart"
      >
        <defs>
          <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => {
          const v = min + span * f;
          return (
            <g key={f}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#27272a" strokeWidth="1" />
              <text x={W - PAD.r + 6} y={y(v) + 3} fontSize="10" fill="#71717a" fontFamily="monospace">
                {v.toFixed(v >= 100 ? 0 : 1)}
              </text>
            </g>
          );
        })}
        {range === "1D" && (
          <line x1={PAD.l} x2={W - PAD.r} y1={y(base)} y2={y(base)} stroke="#52525b" strokeDasharray="3 3" />
        )}
        <path d={area} fill="url(#fill)" />
        <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
        {hv !== null && (
          <g>
            <line x1={x(hv)} x2={x(hv)} y1={PAD.t} y2={H - PAD.b} stroke="#a1a1aa" strokeDasharray="2 3" />
            <circle cx={x(hv)} cy={y(c[hv])} r="3.5" fill={color} stroke="#09090b" strokeWidth="1.5" />
          </g>
        )}
      </svg>
    </div>
  );
}
