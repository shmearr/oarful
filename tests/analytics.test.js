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

function createMockGtagWindow() {
  const dataLayer = [];
  const win = {
    dataLayer,
    gtag: (...args) => {
      dataLayer.push(args);
    }
  };
  return win;
}

test('Analytics: sets persistent onboarding_variant user property and enriches funnel events', () => {
  resetAnalyticsStateForTest();
  const win = createMockGtagWindow();

  initOnboardingAnalytics('holistic_loop', win);
  assert.deepEqual(win.dataLayer[0], [
    'set',
    'user_properties',
    { onboarding_variant: 'holistic_loop' }
  ]);
  assert.deepEqual(getAnalyticsContext(), {
    onboarding_variant: 'holistic_loop',
    viewed_tutorial: false
  });

  // Before tutorial is viewed, viewed_tutorial is false
  trackEvent('game_start', { distance_mode: '200m' }, win);
  assert.deepEqual(win.dataLayer[1], [
    'event',
    'game_start',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: false,
      distance_mode: '200m'
    }
  ]);

  // Opening tutorial flips viewed_tutorial to true
  markTutorialViewed();
  trackEvent('tutorial_open', {}, win);
  assert.deepEqual(win.dataLayer[2], [
    'event',
    'tutorial_open',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: true
    }
  ]);

  trackEvent('tutorial_close', { time_spent_ms: 2450 }, win);
  assert.deepEqual(win.dataLayer[3], [
    'event',
    'tutorial_close',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: true,
      time_spent_ms: 2450
    }
  ]);

  trackEvent('early_reset', { distance_mode: '200m', race_time_sec: 4.2, distance_m: 12.5 }, win);
  assert.deepEqual(win.dataLayer[4], [
    'event',
    'early_reset',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: true,
      distance_mode: '200m',
      race_time_sec: 4.2,
      distance_m: 12.5
    }
  ]);

  trackEvent('race_complete', { distance_mode: '200m', finish_time_sec: 41.12 }, win);
  trackEvent('game_replay', { distance_mode: '200m', previous_outcome: 'completed' }, win);
  assert.equal(win.dataLayer[5][1], 'race_complete');
  assert.equal(win.dataLayer[5][2].onboarding_variant, 'holistic_loop');
  assert.equal(win.dataLayer[5][2].viewed_tutorial, true);
  assert.equal(win.dataLayer[6][1], 'game_replay');
  assert.equal(win.dataLayer[6][2].onboarding_variant, 'holistic_loop');
  assert.equal(win.dataLayer[6][2].viewed_tutorial, true);
});

test('Analytics: dataLayer fallback and ad-blocker resilience never throw', () => {
  resetAnalyticsStateForTest();

  // GTM dataLayer-only (no gtag function)
  const gtmWin = { dataLayer: [] };
  initOnboardingAnalytics('step_by_step', gtmWin);
  trackEvent('game_start', { distance_mode: '500m' }, gtmWin);
  assert.deepEqual(gtmWin.dataLayer[0], {
    event: 'user_properties_set',
    onboarding_variant: 'step_by_step'
  });
  assert.deepEqual(gtmWin.dataLayer[1], {
    event: 'game_start',
    onboarding_variant: 'step_by_step',
    viewed_tutorial: false,
    distance_mode: '500m'
  });

  // Ad-blocker: missing gtag/dataLayer or throwing gtag/dataLayer
  assert.doesNotThrow(() => {
    initOnboardingAnalytics('holistic_loop', null);
    trackEvent('tutorial_open', {}, null);
  });

  const throwingWin = {
    gtag: () => {
      throw new Error('Blocked by adblocker');
    },
    dataLayer: {
      push: () => {
        throw new Error('Blocked by adblocker');
      }
    }
  };
  assert.doesNotThrow(() => {
    initOnboardingAnalytics('holistic_loop', throwingWin);
    trackEvent('early_reset', { race_time_sec: 1.5 }, throwingWin);
  });
});

test('Analytics: new lifecycle helpers (race_capsize, personal_best, share, select_distance_mode)', () => {
  resetAnalyticsStateForTest();
  const win = createMockGtagWindow();
  initOnboardingAnalytics('step_by_step', win);
  markTutorialViewed();

  trackRaceCapsize(
    {
      distanceMode: '200m',
      distanceM: 48.26,
      raceTimeSec: 12.345,
      capsizeSide: 'near'
    },
    win
  );
  assert.deepEqual(win.dataLayer[1], [
    'event',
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
    win
  );
  assert.deepEqual(win.dataLayer[2], [
    'event',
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
    win
  );
  assert.deepEqual(win.dataLayer[3], [
    'event',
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

  trackSelectDistanceMode(500, win);
  assert.deepEqual(win.dataLayer[4], [
    'event',
    'select_distance_mode',
    {
      onboarding_variant: 'step_by_step',
      viewed_tutorial: true,
      distance_mode: '500m'
    }
  ]);

  // Ad-blocker resilience: undefined gtag and dataLayer fail silently
  const emptyWin = {};
  assert.doesNotThrow(() => {
    trackRaceCapsize({ distanceMode: '200m', distanceM: 10, raceTimeSec: 3, capsizeSide: 'far' }, emptyWin);
    trackPersonalBest({ distanceMode: '200m', finishTimeSec: 40, improvementSec: 0 }, emptyWin);
    trackShareResult({ distanceMode: '200m', finishTimeSec: 40, isPersonalBest: false }, emptyWin);
    trackSelectDistanceMode(200, emptyWin);
    trackCaseStudyClick({ screenState: 'start_menu', onboardingVariant: 'step_by_step' }, emptyWin);
  });
});

test('Analytics: trackCaseStudyClick pushes case_study_click and handles undefined dataLayer safely', () => {
  resetAnalyticsStateForTest();
  const win = createMockGtagWindow();
  initOnboardingAnalytics('holistic_loop', win);

  trackCaseStudyClick({ screenState: 'post_race', onboardingVariant: 'holistic_loop' }, win);
  assert.deepEqual(win.dataLayer[1], [
    'event',
    'case_study_click',
    {
      onboarding_variant: 'holistic_loop',
      viewed_tutorial: false,
      link_url: CASE_STUDY_URL,
      screen_state: 'post_race'
    }
  ]);

  // GTM dataLayer-only fallback
  const gtmWin = { dataLayer: [] };
  trackCaseStudyClick({ screenState: 'start_menu', onboardingVariant: 'step_by_step' }, gtmWin);
  assert.deepEqual(gtmWin.dataLayer[0], {
    event: 'case_study_click',
    onboarding_variant: 'step_by_step',
    viewed_tutorial: false,
    link_url: CASE_STUDY_URL,
    screen_state: 'start_menu'
  });

  // Undefined dataLayer & null window never throw
  assert.doesNotThrow(() => {
    trackCaseStudyClick({ screenState: 'start_menu', onboardingVariant: 'step_by_step' }, {});
    trackCaseStudyClick({ screenState: 'post_race', onboardingVariant: 'holistic_loop' }, null);
  });
});
