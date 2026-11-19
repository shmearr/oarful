/**
 * Safe Google Tag / Analytics event helper.
 * Guards against ad-blockers or non-browser environments (e.g. Node tests)
 * and enriches funnel/guardrail events with onboarding A/B experiment context.
 */

const experimentState = {
  onboardingVariant: null,
  viewedTutorial: false
};

function getDefaultWindow() {
  return typeof window !== 'undefined' ? window : null;
}

export function initOnboardingAnalytics(variant, win = getDefaultWindow()) {
  experimentState.onboardingVariant = variant || null;
  if (!variant || !win) return;

  try {
    if (typeof win.gtag === 'function') {
      win.gtag('set', 'user_properties', { onboarding_variant: variant });
    } else if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push({
        event: 'user_properties_set',
        onboarding_variant: variant
      });
    }
  } catch {
    // Ignore errors when gtag/dataLayer is blocked or read-only
  }
}

export function markTutorialViewed() {
  experimentState.viewedTutorial = true;
}

export function getAnalyticsContext() {
  const ctx = {
    viewed_tutorial: experimentState.viewedTutorial
  };
  if (experimentState.onboardingVariant) {
    ctx.onboarding_variant = experimentState.onboardingVariant;
  }
  return ctx;
}

export function resetAnalyticsStateForTest() {
  experimentState.onboardingVariant = null;
  experimentState.viewedTutorial = false;
}

export function trackEvent(eventName, params = {}, win = getDefaultWindow()) {
  const enrichedParams = {
    ...getAnalyticsContext(),
    ...params
  };

  if (!win) return enrichedParams;

  try {
    if (typeof win.gtag === 'function') {
      win.gtag('event', eventName, enrichedParams);
    } else if (Array.isArray(win.dataLayer)) {
      win.dataLayer.push({ event: eventName, ...enrichedParams });
    }
  } catch {
    // Ignore errors when gtag/dataLayer is blocked by ad-blockers
  }

  return enrichedParams;
}
