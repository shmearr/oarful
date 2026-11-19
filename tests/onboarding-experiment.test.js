import test from 'node:test';
import assert from 'node:assert/strict';

import { createPrng } from './helpers/prng.js';
import {
  ONBOARDING_VARIANT_STORAGE_KEY,
  ONBOARDING_VARIANTS,
  getOnboardingVariant,
  getOnboardingVariantFromSearch
} from '../src/ui/onboardingExperiment.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    }
  };
}

test('Onboarding A/B: 50/50 split distribution over simulated sessions', () => {
  assert.equal(
    getOnboardingVariant({ search: '', storage: createMemoryStorage(), random: () => 0.0 }),
    ONBOARDING_VARIANTS.STEP_BY_STEP
  );
  assert.equal(
    getOnboardingVariant({ search: '', storage: createMemoryStorage(), random: () => 0.4999 }),
    ONBOARDING_VARIANTS.STEP_BY_STEP
  );
  assert.equal(
    getOnboardingVariant({ search: '', storage: createMemoryStorage(), random: () => 0.5 }),
    ONBOARDING_VARIANTS.HOLISTIC_LOOP
  );
  assert.equal(
    getOnboardingVariant({ search: '', storage: createMemoryStorage(), random: () => 0.9999 }),
    ONBOARDING_VARIANTS.HOLISTIC_LOOP
  );

  const prng = createPrng(4242);
  let stepCount = 0;
  let holisticCount = 0;
  const totalRuns = 2000;

  for (let i = 0; i < totalRuns; i++) {
    const variant = getOnboardingVariant({
      search: '',
      storage: createMemoryStorage(),
      random: prng
    });
    if (variant === ONBOARDING_VARIANTS.STEP_BY_STEP) {
      stepCount++;
    } else if (variant === ONBOARDING_VARIANTS.HOLISTIC_LOOP) {
      holisticCount++;
    } else {
      assert.fail(`Unexpected variant: ${variant}`);
    }
  }

  assert.equal(stepCount + holisticCount, totalRuns);
  const stepRatio = stepCount / totalRuns;
  assert.ok(stepRatio > 0.46 && stepRatio < 0.54, `Expected ~0.50 split, got ${stepRatio}`);
});

test('Onboarding A/B: localStorage stickiness across reloads and safe error handling', () => {
  const mem = createMemoryStorage();

  // Initial assignment chooses holistic_loop (random >= 0.5) and persists it
  const first = getOnboardingVariant({ search: '', storage: mem, random: () => 0.8 });
  assert.equal(first, ONBOARDING_VARIANTS.HOLISTIC_LOOP);
  assert.equal(mem.getItem(ONBOARDING_VARIANT_STORAGE_KEY), ONBOARDING_VARIANTS.HOLISTIC_LOOP);

  // Subsequent reload ignores random() and stays sticky in holistic_loop
  const second = getOnboardingVariant({ search: '', storage: mem, random: () => 0.1 });
  assert.equal(second, ONBOARDING_VARIANTS.HOLISTIC_LOOP);

  // Invalid stored value is ignored and replaced cleanly
  mem.setItem(ONBOARDING_VARIANT_STORAGE_KEY, 'corrupted_value');
  const recovered = getOnboardingVariant({ search: '', storage: mem, random: () => 0.2 });
  assert.equal(recovered, ONBOARDING_VARIANTS.STEP_BY_STEP);
  assert.equal(mem.getItem(ONBOARDING_VARIANT_STORAGE_KEY), ONBOARDING_VARIANTS.STEP_BY_STEP);

  // Restricted storage that throws does not crash
  const restricted = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    }
  };
  assert.equal(
    getOnboardingVariant({ search: '', storage: restricted, random: () => 0.75 }),
    ONBOARDING_VARIANTS.HOLISTIC_LOOP
  );
});

test('Onboarding A/B: URL query override takes precedence without mutating localStorage', () => {
  assert.equal(getOnboardingVariantFromSearch('?ab=holistic'), ONBOARDING_VARIANTS.HOLISTIC_LOOP);
  assert.equal(getOnboardingVariantFromSearch('?foo=1&ab=steps'), ONBOARDING_VARIANTS.STEP_BY_STEP);
  assert.equal(getOnboardingVariantFromSearch('?ab=unknown'), null);
  assert.equal(getOnboardingVariantFromSearch(''), null);

  const mem = createMemoryStorage();
  mem.setItem(ONBOARDING_VARIANT_STORAGE_KEY, ONBOARDING_VARIANTS.STEP_BY_STEP);

  // ?ab=holistic overrides saved step_by_step without overwriting storage
  const overridden = getOnboardingVariant({
    search: '?ab=holistic',
    storage: mem,
    random: () => 0.1
  });
  assert.equal(overridden, ONBOARDING_VARIANTS.HOLISTIC_LOOP);
  assert.equal(mem.getItem(ONBOARDING_VARIANT_STORAGE_KEY), ONBOARDING_VARIANTS.STEP_BY_STEP);

  // Removing override returns to the persisted cohort
  assert.equal(
    getOnboardingVariant({ search: '', storage: mem, random: () => 0.9 }),
    ONBOARDING_VARIANTS.STEP_BY_STEP
  );
});
