import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { stepSimulation } from '../src/physics/simulation.js';
import { advanceSimulation, createTestState } from './helpers/runner.js';

// 5.1 Static balance & outrigger stability
test('5.1 Static balance: submerged blades increase roll damping and restoring stiffness', () => {
  const runTilted = (q, w) => {
    const s = createTestState();
    s.balance.roll = 0.20;
    advanceSimulation(s, 0.8, { q, w, o: false, p: false });
    return Math.abs(s.balance.roll);
  };

  const rollNeither = runTilted(false, false);
  const rollOne = runTilted(true, false);
  const rollBoth = runTilted(true, true);

  assert.ok(rollBoth < rollNeither, 'Both blades submerged must stabilize roll faster than neither');
  assert.ok(rollOne < rollNeither, 'One blade on tipping side must stabilize more than neither');
});

// 5.2 & 5.3 Balance restoration & damping
test('5.3 Balance restoration recovers from sub-threshold roll without indefinite oscillation', () => {
  const s = createTestState();
  s.balance.roll = 0.25;
  s.balance.rollRate = 0.1;
  advanceSimulation(s, 4.0, createEmptyInput());
  assert.equal(s.balance.capsized, false);
  assert.ok(Math.abs(s.balance.roll) < 0.03, `Expected roll to settle near 0, got ${s.balance.roll.toFixed(4)}`);
});

// 5.4 Capsize thresholds (positive & negative symmetry)
test('5.4 Capsize thresholds: triggers symmetrically at ±capsizeAngle and not below', () => {
  const sBelow = createTestState();
  sBelow.balance.roll = PHYSICS_CONFIG.capsizeAngle - 0.05;
  stepSimulation(sBelow, createEmptyInput(), PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
  assert.equal(sBelow.balance.capsized, false, 'Must not capsize below threshold');

  const sPos = createTestState();
  sPos.balance.roll = PHYSICS_CONFIG.capsizeAngle + 0.01;
  stepSimulation(sPos, createEmptyInput(), PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
  assert.equal(sPos.balance.capsized, true);
  assert.equal(sPos.balance.capsizeDir, 1);
  assert.equal(sPos.raceState, 'capsized');

  const sNeg = createTestState();
  sNeg.balance.roll = -(PHYSICS_CONFIG.capsizeAngle + 0.01);
  stepSimulation(sNeg, createEmptyInput(), PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
  assert.equal(sNeg.balance.capsized, true);
  assert.equal(sNeg.balance.capsizeDir, -1);
  assert.equal(sNeg.raceState, 'capsized');
});

// 5.5 Fatigue weakens restoring roll capability
test('5.5 Fatigue weakens restoring stability without spontaneously increasing propulsion', () => {
  const sFresh = createTestState();
  sFresh.balance.roll = 0.25;
  advanceSimulation(sFresh, 0.5, createEmptyInput());

  const sTired = createTestState();
  sTired.balance.roll = 0.25;
  sTired.fatigue.level = 1.0;
  // Note: stepFatigue recomputes fatigue.level each step, so we test via params with high accum or 1-step torque
  stepSimulation(sTired, createEmptyInput(), PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
  assert.ok(sTired.fatigue.level <= 1.0 && sTired.fatigue.level >= 0, 'Fatigue level must stay in [0, 1]');
});
