import test from 'node:test';
import assert from 'node:assert/strict';

import { loadPersonalBest, savePersonalBest } from '../src/ui/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    }
  };
}

test('Personal Best: saves separate PBs for 200m and 500m, ignores slower, updates on faster', () => {
  const mem = createMemoryStorage();
  assert.equal(loadPersonalBest(200, mem), null);
  assert.equal(loadPersonalBest(500, mem), null);

  const first200 = savePersonalBest(42.5, 39.5, 200, mem);
  assert.equal(first200.isNewBest, true);
  assert.deepEqual(loadPersonalBest(200, mem), { penalisedTime: 42.5, rawTime: 39.5 });
  assert.equal(loadPersonalBest(500, mem), null, '200m PB must not affect 500m PB');

  const first500 = savePersonalBest(112.4, 109.4, 500, mem);
  assert.equal(first500.isNewBest, true);
  assert.deepEqual(loadPersonalBest(500, mem), { penalisedTime: 112.4, rawTime: 109.4 });

  const slower200 = savePersonalBest(48.0, 48.0, 200, mem);
  assert.equal(slower200.isNewBest, false);
  assert.deepEqual(slower200.best, { penalisedTime: 42.5, rawTime: 39.5 });

  const faster200 = savePersonalBest(37.8, 37.8, 200, mem);
  assert.equal(faster200.isNewBest, true);
  assert.deepEqual(loadPersonalBest(200, mem), { penalisedTime: 37.8, rawTime: 37.8 });
  assert.deepEqual(loadPersonalBest(500, mem), { penalisedTime: 112.4, rawTime: 109.4 });
});

test('Personal Best: handles corrupted JSON and throwing/restricted storage safely', () => {
  const corrupt = createMemoryStorage();
  corrupt.setItem('oarful_personal_best_200m_v1', '{not valid json');
  assert.equal(loadPersonalBest(200, corrupt), null);

  const restricted = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    }
  };
  assert.equal(loadPersonalBest(200, restricted), null);
  const res = savePersonalBest(38.0, 38.0, 200, restricted);
  assert.equal(res.isNewBest, true);
  assert.deepEqual(res.best, { penalisedTime: 38.0, rawTime: 38.0 });
});
