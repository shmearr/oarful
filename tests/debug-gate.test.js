import test from 'node:test';
import assert from 'node:assert/strict';

import { isDebugModeEnabled } from '../src/ui/DebugOverlay.js';

test('F2 Debug QA Gate: disabled in production by default, enabled via QA query params or dev mode', () => {
  assert.equal(isDebugModeEnabled({ search: '', isDev: false }), false);
  assert.equal(isDebugModeEnabled({ search: '?ab=holistic', isDev: false }), false);
  assert.equal(isDebugModeEnabled({ search: '?debug=0&qa=0', isDev: false }), false);

  assert.equal(isDebugModeEnabled({ search: '?debug=1', isDev: false }), true);
  assert.equal(isDebugModeEnabled({ search: '?debug=true', isDev: false }), true);
  assert.equal(isDebugModeEnabled({ search: '?qa=1', isDev: false }), true);
  assert.equal(isDebugModeEnabled({ search: '?ab=steps&qa=true', isDev: false }), true);

  assert.equal(isDebugModeEnabled({ search: '', isDev: true }), true);
});
