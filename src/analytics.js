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

export function trackRaceCapsize(
  { distanceMode, distanceM, raceTimeSec, capsizeSide },
  win = getDefaultWindow()
) {
  return trackEvent(
    'race_capsize',
    {
      distance_mode: distanceMode,
      distance_m: Number(Number(distanceM).toFixed(1)),
      race_time_sec: Number(Number(raceTimeSec).toFixed(2)),
      capsize_side: capsizeSide
    },
    win
  );
}

export function trackPersonalBest(
  { distanceMode, finishTimeSec, improvementSec = 0 },
  win = getDefaultWindow()
) {
  return trackEvent(
    'personal_best',
    {
      distance_mode: distanceMode,
      finish_time_sec: Number(Number(finishTimeSec).toFixed(2)),
      improvement_sec: Number(Number(improvementSec).toFixed(2))
    },
    win
  );
}

export function trackShareResult(
  { distanceMode, finishTimeSec, isPersonalBest },
  win = getDefaultWindow()
) {
  return trackEvent(
    'share',
    {
      method: 'clipboard',
      content_type: 'race_result',
      distance_mode: distanceMode,
      finish_time_sec: Number(Number(finishTimeSec).toFixed(2)),
      is_personal_best: Boolean(isPersonalBest)
    },
    win
  );
}

export const CASE_STUDY_URL =
  'https://sameerbhagwat.vercel.app/oarful.html?utm_source=oarful_game&utm_medium=footer_cta';

export function trackSelectDistanceMode(distanceM, win = getDefaultWindow()) {
  return trackEvent(
    'select_distance_mode',
    {
      distance_mode: `${distanceM}m`
    },
    win
  );
}

export function trackCaseStudyClick(
  { screenState = 'start_menu', linkUrl = CASE_STUDY_URL, onboardingVariant = null } = {},
  win = getDefaultWindow()
) {
  const params = {
    link_url: linkUrl,
    screen_state: screenState
  };
  if (onboardingVariant) {
    params.onboarding_variant = onboardingVariant;
  }
  return trackEvent('case_study_click', params, win);
}
