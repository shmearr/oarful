import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CASE_STUDY_URL,
  getAnalyticsContext,
  initOnboardingAnalytics,
  markTutorialViewed,
  resetAnalyticsStateForTest,
  trackCaseStudyClick,
  trackEvent,
  trackPersonalBest,
  trackRaceCapsize,
  trackSelectDistanceMode,
  trackShareResult
} from '../src/analytics.js';

function createMockTracker() {
  const events = [];
  const trackFn = (eventName, params) => {
    events.push([eventName, params]);
  };
  return { events, trackFn };
}

test('Analytics: stores onboarding_variant context and enriches funnel events', () => {
  resetAnalyticsStateForTest();
  const { events, trackFn } = createMockTracker();

  initOnboardingAnalytics('holistic_loop');
  assert.deepEqual(getAnalyticsContext(), {
    onboarding_variant: 'holistic_loop',
    viewed_tutorial: false
  });

  // Before tutorial is viewed, viewed_tutorial is false
  trackEvent('game_start', { distance_mode: '200m' }, trackFn);
  assert.deepEqual(events[0], [
    'game_start',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: false,
      distance_mode: '200m'
    }
  ]);

  // Opening tutorial flips viewed_tutorial to true
  markTutorialViewed();
  trackEvent('tutorial_open', {}, trackFn);
  assert.deepEqual(events[1], [
    'tutorial_open',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: true
    }
  ]);

  trackEvent('tutorial_close', { time_spent_ms: 2450 }, trackFn);
  assert.deepEqual(events[2], [
    'tutorial_close',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: true,
      time_spent_ms: 2450
    }
  ]);

  trackEvent('early_reset', { distance_mode: '200m', race_time_sec: 4.2, distance_m: 12.5 }, trackFn);
  assert.deepEqual(events[3], [
    'early_reset',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: true,
      distance_mode: '200m',
      race_time_sec: 4.2,
      distance_m: 12.5
    }
  ]);

  trackEvent('race_complete', { distance_mode: '200m', finish_time_sec: 41.12 }, trackFn);
  trackEvent('game_replay', { distance_mode: '200m', previous_outcome: 'completed' }, trackFn);
  assert.equal(events[4][0], 'race_complete');
  assert.equal(events[4][1].onboarding_variant, 'holistic_loop');
  assert.equal(events[4][1].viewed_tutorial, true);
  assert.equal(events[5][0], 'game_replay');
  assert.equal(events[5][1].onboarding_variant, 'holistic_loop');
  assert.equal(events[5][1].viewed_tutorial, true);
});

test('Analytics: non-browser and ad-blocker resilience never throw', () => {
  resetAnalyticsStateForTest();

  // Default tracker in Node (no window) and null tracker fail silently
  assert.doesNotThrow(() => {
    initOnboardingAnalytics('holistic_loop');
    trackEvent('tutorial_open', {});
    trackEvent('tutorial_open', {}, null);
  });

  const throwingTracker = () => {
    throw new Error('Blocked by adblocker');
  };
  assert.doesNotThrow(() => {
    trackEvent('early_reset', { race_time_sec: 1.5 }, throwingTracker);
  });
});

test('Analytics: lifecycle helpers (race_capsize, personal_best, share, select_distance_mode)', () => {
  resetAnalyticsStateForTest();
  const { events, trackFn } = createMockTracker();
  initOnboardingAnalytics('step_by_step');
  markTutorialViewed();

  trackRaceCapsize(
    {
      distanceMode: '200m',
      distanceM: 48.26,
      raceTimeSec: 12.345,
      capsizeSide: 'near'
    },
    trackFn
  );
  assert.deepEqual(events[0], [
    'race_capsize',
    {
      onboarding_variant: 'step_by_step',
      viewed_tutorial: true,
      distance_mode: '200m',
      distance_m: 48.3,
      race_time_sec: 12.35,
      capsize_side: 'near'
    }
  ]);

  trackPersonalBest(
    {
      distanceMode: '500m',
      finishTimeSec: 94.864,
      improvementSec: 3.126
    },
    trackFn
  );
  assert.deepEqual(events[1], [
    'personal_best',
    {
      onboarding_variant: 'step_by_step',
      viewed_tutorial: true,
      distance_mode: '500m',
      finish_time_sec: 94.86,
      improvement_sec: 3.13
    }
  ]);

  trackShareResult(
    {
      distanceMode: '200m',
      finishTimeSec: 38.456,
      isPersonalBest: true
    },
    trackFn
  );
  assert.deepEqual(events[2], [
    'share',
    {
      onboarding_variant: 'step_by_step',
      viewed_tutorial: true,
      method: 'clipboard',
      content_type: 'race_result',
      distance_mode: '200m',
      finish_time_sec: 38.46,
      is_personal_best: true
    }
  ]);

  trackSelectDistanceMode(500, trackFn);
  assert.deepEqual(events[3], [
    'select_distance_mode',
    {
      onboarding_variant: 'step_by_step',
      viewed_tutorial: true,
      distance_mode: '500m'
    }
  ]);

  // Ad-blocker resilience: missing tracker fails silently
  assert.doesNotThrow(() => {
    trackRaceCapsize({ distanceMode: '200m', distanceM: 10, raceTimeSec: 3, capsizeSide: 'far' }, null);
    trackPersonalBest({ distanceMode: '200m', finishTimeSec: 40, improvementSec: 0 }, null);
    trackShareResult({ distanceMode: '200m', finishTimeSec: 40, isPersonalBest: false }, null);
    trackSelectDistanceMode(200, null);
    trackCaseStudyClick({ screenState: 'start_menu', onboardingVariant: 'step_by_step' }, null);
  });
});

test('Analytics: trackCaseStudyClick sends case_study_click and handles missing tracker safely', () => {
  resetAnalyticsStateForTest();
  const { events, trackFn } = createMockTracker();
  initOnboardingAnalytics('holistic_loop');

  trackCaseStudyClick({ screenState: 'post_race', onboardingVariant: 'holistic_loop' }, trackFn);
  assert.deepEqual(events[0], [
    'case_study_click',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: false,
      link_url: CASE_STUDY_URL,
      screen_state: 'post_race'
    }
  ]);

  assert.doesNotThrow(() => {
    trackCaseStudyClick({ screenState: 'start_menu', onboardingVariant: 'step_by_step' }, undefined);
    trackCaseStudyClick({ screenState: 'post_race', onboardingVariant: 'holistic_loop' }, null);
  });
});
