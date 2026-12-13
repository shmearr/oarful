/**
 * Safe Vercel Web Analytics event helper.
 * Guards against ad-blockers or non-browser environments (e.g. Node tests)
 * and enriches funnel/guardrail events with onboarding A/B experiment context.
 */

import { track } from '@vercel/analytics';

const experimentState = {
  onboardingVariant: null,
  viewedTutorial: false
};

export function initOnboardingAnalytics(variant) {
  experimentState.onboardingVariant = variant || null;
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

export function trackEvent(eventName, params = {}, trackFn = track) {
  const enrichedParams = {
    ...getAnalyticsContext(),
    ...params
  };

  if (typeof trackFn !== 'function') return enrichedParams;
  if (trackFn === track && typeof window === 'undefined') return enrichedParams;

  try {
    trackFn(eventName, enrichedParams);
  } catch {
    // Ignore errors when analytics is blocked or unavailable
  }

  return enrichedParams;
}

export function trackRaceCapsize(
  { distanceMode, distanceM, raceTimeSec, capsizeSide },
  trackFn = track
) {
  return trackEvent(
    'race_capsize',
    {
      distance_mode: distanceMode,
      distance_m: Number(Number(distanceM).toFixed(1)),
      race_time_sec: Number(Number(raceTimeSec).toFixed(2)),
      capsize_side: capsizeSide
    },
    trackFn
  );
}

export function trackPersonalBest(
  { distanceMode, finishTimeSec, improvementSec = 0 },
  trackFn = track
) {
  return trackEvent(
    'personal_best',
    {
      distance_mode: distanceMode,
      finish_time_sec: Number(Number(finishTimeSec).toFixed(2)),
      improvement_sec: Number(Number(improvementSec).toFixed(2))
    },
    trackFn
  );
}

export function trackShareResult(
  { distanceMode, finishTimeSec, isPersonalBest },
  trackFn = track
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
    trackFn
  );
}

export const CASE_STUDY_URL =
  'https://sameerbhagwat.vercel.app/oarful.html?utm_source=oarful_game&utm_medium=footer_cta';

export function trackSelectDistanceMode(distanceM, trackFn = track) {
  return trackEvent(
    'select_distance_mode',
    {
      distance_mode: `${distanceM}m`
    },
    trackFn
  );
}

export function trackCaseStudyClick(
  { screenState = 'start_menu', linkUrl = CASE_STUDY_URL, onboardingVariant = null } = {},
  trackFn = track
) {
  const params = {
    link_url: linkUrl,
    screen_state: screenState
  };
  if (onboardingVariant) {
    params.onboarding_variant = onboardingVariant;
  }
  return trackEvent('case_study_click', params, trackFn);
}
