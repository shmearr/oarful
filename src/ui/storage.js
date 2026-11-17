/**
 * Safe localStorage wrapper for per-distance personal best persistence.
 * All storage access is wrapped in try/catch for restricted browser environments.
 */

function getPbStorageKey(courseLength = 200) {
  return `oarful_personal_best_${courseLength}m_v1`;
}

function getDefaultStorage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadPersonalBest(courseLength = 200, storage = getDefaultStorage()) {
  try {
    if (!storage) return null;
    const raw = storage.getItem(getPbStorageKey(courseLength));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.penalisedTime === 'number' &&
      Number.isFinite(parsed.penalisedTime) &&
      typeof parsed.rawTime === 'number' &&
      Number.isFinite(parsed.rawTime)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function savePersonalBest(penalisedTime, rawTime, courseLength = 200, storage = getDefaultStorage()) {
  const existing = loadPersonalBest(courseLength, storage);
  const isNewBest = !existing || penalisedTime < existing.penalisedTime;
  const best = isNewBest ? { penalisedTime, rawTime } : existing;

  if (isNewBest && storage) {
    try {
      storage.setItem(getPbStorageKey(courseLength), JSON.stringify(best));
    } catch {
      // Ignore storage errors (private browsing / quota / disabled storage)
    }
  }

  return { isNewBest, best };
}
