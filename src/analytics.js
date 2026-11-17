/**
 * Safe Google Tag / Analytics event helper.
 * Guards against ad-blockers or non-browser environments (e.g. Node tests).
 */
export function trackEvent(eventName, params = {}) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventName, params);
  }
}
