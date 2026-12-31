"use client";

import { useRef, useState } from "react";
import { t, type Locale } from "@/lib/i18n";
import type { ScoreHistoryPoint } from "@/lib/types";

const W = 400;
const H = 128;
const PAD = { l: 24, r: 10, t: 12, b: 22 };

export function ScoreHistoryChart({
  points,
  locale,
}: {
  points: ScoreHistoryPoint[];
  locale: Locale;
}) {
  const copy = t(locale);
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (!points || points.length === 0) {
    return (
      <section className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-400">
          {copy.scoreHistoryTitle}
        </h3>
        <p className="mt-1.5 text-[11px] text-zinc-500">{copy.scoreHistoryEmpty}</p>
      </section>
    );
  }

  const n = points.length;
  const x = (i: number) =>
    n === 1
      ? PAD.l + (W - PAD.l - PAD.r) / 2
      : PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - Math.max(0, Math.min(10, v)) / 10) * (H - PAD.t - PAD.b);

  const dodgePath = points
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.dodge).toFixed(1)}`)
    .join("");
  const erPath = points
    .map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.er).toFixed(1)}`)
    .join("");

  const onMove = (e: React.PointerEvent) => {
    if (n <= 1) {
      setHover(0);
      return;
    }
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const active = hover !== null ? points[hover] : points[n - 1];

  return (
    <section className="mt-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-400">
          {copy.scoreHistoryTitle}
        </h3>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span className="flex items-center gap-1 text-emerald-300">
            <span className="h-1.5 w-3 rounded-full bg-emerald-400" />
            {copy.dodgeSeriesLabel}: {active.dodge.toFixed(1)}
          </span>
          <span className="flex items-center gap-1 text-amber-300">
            <span className="h-1.5 w-3 rounded-full bg-amber-400" />
            {copy.erSeriesLabel}: {active.er.toFixed(1)}
          </span>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={copy.scoreHistoryTitle}
      >
        {[0, 5, 10].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="#27272a" strokeWidth="1" />
            <text x={4} y={y(v) + 3} fontSize="9" fill="#71717a" fontFamily="monospace">
              {v}
            </text>
          </g>
        ))}

        {/* ER event markers */}
        {points.map((p, i) =>
          p.ev === "ER" ? (
            <g key={`ev-${p.d}`}>
              <line x1={x(i)} x2={x(i)} y1={PAD.t} y2={H - PAD.b} stroke="#fb7185" strokeDasharray="2 2" strokeOpacity="0.6" />
              <text x={x(i)} y={H - 6} textAnchor="middle" fontSize="8" fill="#fda4af" fontFamily="monospace">
                ER
              </text>
            </g>
          ) : null
        )}

        {n > 1 && (
          <>
            <path d={dodgePath} fill="none" stroke="#34d399" strokeWidth="1.8" strokeLinejoin="round" />
            <path d={erPath} fill="none" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" strokeDasharray="4 2" />
          </>
        )}

        {points.map((p, i) => (
          <g key={p.d}>
            <circle cx={x(i)} cy={y(p.dodge)} r={hover === i || n === 1 ? 3.5 : 2} fill="#34d399" />
            <circle cx={x(i)} cy={y(p.er)} r={hover === i || n === 1 ? 3.5 : 2} fill="#fbbf24" />
          </g>
        ))}

        {hover !== null && n > 1 && (
          <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="#a1a1aa" strokeDasharray="2 3" />
        )}
      </svg>

      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-zinc-400">
        <span>
          {active.d}
          {active.ev === "ER" ? ` · ⚠️ ${copy.erEventLabel}` : ""}
        </span>
        {n === 1 && <span className="font-sans text-zinc-500">{copy.scoreHistorySingleNote}</span>}
      </div>
    </section>
  );
}
