"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

/**
 * Global passive click listener for outbound http(s) links.
 * Never calls preventDefault() so navigation is never delayed or blocked.
 */
export function AnalyticsListener() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      try {
        const target = e.target as HTMLElement | null;
        const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
        if (!anchor) return;

        const href = anchor.getAttribute("href");
        if (!href || (!href.startsWith("http://") && !href.startsWith("https://"))) {
          return;
        }

        const url = new URL(href, window.location.origin);
        if (url.origin === window.location.origin) return;

        trackEvent("outbound_click", {
          target_domain: url.hostname,
          link_text: (anchor.textContent || "").trim().slice(0, 80) || "link",
          link_url: url.href,
          source_page: window.location.pathname || "/",
        });
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener("click", onClick, { capture: true, passive: true });
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);

  return null;
}
