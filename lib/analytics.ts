export type AnalyticsPayload = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/**
 * Non-blocking GA4 event tracker.
 * Uses `transport_type: 'beacon'` when gtag is loaded (PUBLIC_GA_MEASUREMENT_ID set);
 * falls back to `console.debug('[mondaybull:event]', ...)` when unconfigured.
 */
export function trackEvent(eventName: string, payload: AnalyticsPayload = {}): void {
  if (typeof window === "undefined") return;

  try {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, {
        ...payload,
        transport_type: "beacon",
      });
    } else {
      console.debug("[mondaybull:event]", eventName, payload);
    }
  } catch {
    // Never throw or block UI interactions
  }
}
