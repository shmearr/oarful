import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { stepSimulation } from '../src/physics/simulation.js';
import { advanceSimulation, createTestState } from './helpers/runner.js';

// 7. Course and boundary physics
test('7.1 Lateral drag increases near ±6m boundary and penalty triggers strictly >6m with 1m re-arm', () => {
  // Compare lateral deceleration at y=0 vs y=5.8m
  const sCenter = createTestState({ boat: { y: 0, vy: 1.5, speed: 1.5, latSpeed: 1.5 } });
  const sEdge = createTestState({ boat: { y: 5.8, vy: 1.5, speed: 1.5, latSpeed: 1.5 } });
  advanceSimulation(sCenter, 0.4, createEmptyInput());
  advanceSimulation(sEdge, 0.4, createEmptyInput());
  assert.ok(sEdge.boat.latSpeed < sCenter.boat.latSpeed, 'Lateral drag must be higher near the boundary');

  // Boundary exact conditions: just inside (5.99), exactly on (6.00), just outside (6.01)
  const s = createTestState();
  const dt = PHYSICS_CONFIG.fixedDt;
  const empty = createEmptyInput();
  stepSimulation(s, { ...empty, p: true }, dt, PHYSICS_CONFIG);

  s.boat.y = 5.99;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  assert.equal(s.penaltyCount, 0, 'Just inside (5.99m) must not penalise');

  s.boat.y = 6.0;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  assert.equal(s.penaltyCount, 0, 'Exactly on boundary (6.00m) must not penalise');

  s.boat.y = 6.01;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  assert.equal(s.penaltyCount, 1, 'Just outside (6.01m) must trigger +3s penalty');

  // Note: Per project spec, staying outside does NOT capsize; consequences are penalty + extra drag only.
  advanceSimulation(s, 3.0, empty);
  assert.equal(s.balance.capsized, false, 'Staying outside course must not capsize');
  assert.equal(s.boat.heading, 0, 'Boundary position must not alter heading');
});
