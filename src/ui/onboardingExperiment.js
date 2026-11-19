/**
 * Deterministic A/B experiment bucketing for Oarful's beginner onboarding modal.
 * Supports URL query overrides (?ab=holistic | ?ab=steps) for QA/demos without
 * mutating persisted cohort assignment in localStorage.
 */

export const ONBOARDING_VARIANT_STORAGE_KEY = 'oarful_onboarding_variant';

export const ONBOARDING_VARIANTS = Object.freeze({
  STEP_BY_STEP: 'step_by_step',
  HOLISTIC_LOOP: 'holistic_loop'
});

function getDefaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function getDefaultSearch() {
  try {
    return typeof window !== 'undefined' && window.location ? window.location.search : '';
  } catch {
    return '';
  }
}

function isValidVariant(value) {
  return value === ONBOARDING_VARIANTS.STEP_BY_STEP || value === ONBOARDING_VARIANTS.HOLISTIC_LOOP;
}

export function getOnboardingVariantFromSearch(search = getDefaultSearch()) {
  if (!search) return null;
  const ab = new URLSearchParams(search).get('ab');
  if (ab === 'holistic') return ONBOARDING_VARIANTS.HOLISTIC_LOOP;
  if (ab === 'steps') return ONBOARDING_VARIANTS.STEP_BY_STEP;
  return null;
}

export function getOnboardingVariant({
  search = getDefaultSearch(),
  storage = getDefaultStorage(),
  random = Math.random
} = {}) {
  const override = getOnboardingVariantFromSearch(search);
  if (override) return override;

  if (storage) {
    try {
      const saved = storage.getItem(ONBOARDING_VARIANT_STORAGE_KEY);
      if (isValidVariant(saved)) return saved;
    } catch {
      // Ignore storage read errors in restricted environments
    }
  }

  const assigned = random() < 0.5
    ? ONBOARDING_VARIANTS.STEP_BY_STEP
    : ONBOARDING_VARIANTS.HOLISTIC_LOOP;

  if (storage) {
    try {
      storage.setItem(ONBOARDING_VARIANT_STORAGE_KEY, assigned);
    } catch {
      // Ignore storage write errors (private browsing / quota / disabled storage)
    }
  }

  return assigned;
}
