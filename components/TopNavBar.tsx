"use client";

import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { t, type Locale } from "@/lib/i18n";

export type NavSectionKey =
  | "hot_pick"
  | "watchlist"
  | "upcoming_earnings"
  | "score_history"
  | "estimator"
  | "methodology";

interface TopNavBarProps {
  locale: Locale;
  hotPickCount: number;
  watchlistCount: number;
  earningsCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onJumpSection: (sectionId: string, key: NavSectionKey) => void;
}

const SECTIONS: { id: string; key: NavSectionKey }[] = [
  { id: "hot-pick", key: "hot_pick" },
  { id: "watchlist", key: "watchlist" },
  { id: "upcoming-earnings", key: "upcoming_earnings" },
  { id: "score-history", key: "score_history" },
  { id: "estimator", key: "estimator" },
  { id: "methodology", key: "methodology" },
];

export function TopNavBar({
  locale,
  hotPickCount,
  watchlistCount,
  earningsCount,
  searchQuery,
  onSearchChange,
  onJumpSection,
}: TopNavBarProps) {
  const copy = t(locale);
  const [activeId, setActiveId] = useState<string>("hot-pick");

  useEffect(() => {
    const elements = SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0.05 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [watchlistCount]);

  const labels: Record<NavSectionKey, { text: string; badge?: string }> = {
    hot_pick: { text: copy.navHotPick, badge: hotPickCount > 0 ? `🔥 ${hotPickCount}` : "🔥" },
    watchlist: { text: `★ ${copy.navWatchlist}`, badge: String(watchlistCount) },
    upcoming_earnings: { text: copy.navUpcomingEr, badge: earningsCount > 0 ? String(earningsCount) : undefined },
    score_history: { text: copy.navScoreTrend },
    estimator: { text: copy.navEstimator },
    methodology: { text: copy.navMethodology },
  };

  return (
    <nav
      aria-label={copy.topNavAria}
      className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:flex-nowrap">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SECTIONS.map((sec) => {
            const isActive = activeId === sec.id;
            const item = labels[sec.key];
            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveId(sec.id);
                  trackEvent("tool_use", {
                    tool_name: "top_nav_tab",
                    action: `jump_${sec.key}`,
                    source_page: typeof window !== "undefined" ? window.location.pathname || "/" : "/",
                  });
                  onJumpSection(sec.id, sec.key);
                }}
                aria-current={isActive ? "location" : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-amber-400 text-zinc-950 shadow-sm"
                    : "border border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:text-white"
                }`}
              >
                <span>{item.text}</span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                      isActive ? "bg-zinc-950/15 text-zinc-950" : "bg-zinc-800 text-amber-300"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </a>
            );
          })}
        </div>

        <input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={copy.searchPlaceholder}
          aria-label="Search"
          className="w-full shrink-0 rounded-lg border border-zinc-800 bg-zinc-900/90 px-3 py-1 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-400 sm:w-56"
        />
      </div>
    </nav>
  );
}
