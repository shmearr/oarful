import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { stepSimulation } from '../src/physics/simulation.js';
import { advanceSimulation, createTestState, idealRhythmInput } from './helpers/runner.js';

function simulateWithRenderFps(renderDts, totalDurationSec, inputFn) {
  const s = createTestState();
  const fixedDt = PHYSICS_CONFIG.fixedDt;
  let acc = 0;
  let simTime = 0;
  let frameIdx = 0;
  let elapsedRender = 0;

  while (elapsedRender < totalDurationSec - 1e-9) {
    const rawDt = renderDts[frameIdx % renderDts.length];
    const frameDt = Math.min(rawDt, PHYSICS_CONFIG.maxFrameDt);
    elapsedRender += rawDt;
    frameIdx += 1;
    acc += frameDt;

    let steps = 0;
    while (acc >= fixedDt && steps < PHYSICS_CONFIG.maxStepsPerFrame) {
      stepSimulation(s, inputFn(simTime), fixedDt, PHYSICS_CONFIG);
      simTime += fixedDt;
      acc -= fixedDt;
      steps += 1;
    }
  }
  return s;
}

// 8.1 Timestep / render-FPS independence
test('8.1 Render-rate independence across 30, 60, 120 FPS and variable frame rates', () => {
  const r30 = simulateWithRenderFps([1 / 30], 10.0, idealRhythmInput);
  const r60 = simulateWithRenderFps([1 / 60], 10.0, idealRhythmInput);
  const r120 = simulateWithRenderFps([1 / 120], 10.0, idealRhythmInput);
  const rVar = simulateWithRenderFps([1 / 45, 1 / 90, 1 / 60, 1 / 120], 10.0, idealRhythmInput);

  assert.ok(Math.abs(r30.boat.distance - r120.boat.distance) < 0.05, '30 FPS vs 120 FPS distance should match');
  assert.ok(Math.abs(r60.boat.distance - r120.boat.distance) < 0.05, '60 FPS vs 120 FPS distance should match');
  assert.ok(Math.abs(rVar.boat.distance - r120.boat.distance) < 0.15, 'Variable FPS vs 120 FPS distance should match');
});

// 8.2 Long-duration stability (30s, 2m, 5m) & clean resets
test('8.2 Long-duration stability up to 5 minutes and repeated reset isolation', () => {
  for (const dur of [30, 120, 300]) {
    const s = createTestState();
    advanceSimulation(s, dur, idealRhythmInput);
    const nums = [
      s.boat.x, s.boat.y, s.boat.vx, s.boat.vy, s.boat.heading, s.boat.yawRate,
      s.balance.roll, s.balance.rollRate, s.fatigue.level
    ];
    for (const n of nums) {
      assert.ok(Number.isFinite(n), `State must remain finite at ${dur}s`);
    }
  }

  // Reset produces identical fresh state
  const s1 = createTestState();
  const s2 = createTestState();
  advanceSimulation(s1, 5.0, idealRhythmInput);
  const sReset = createTestState();
  assert.deepEqual(sReset, s2, 'Fresh state after reset must match clean initial state');
});

// 8.3 Deterministic replay
test('8.3 Deterministic replay yields bit-identical final state', () => {
  const s1 = createTestState();
  const s2 = createTestState();
  advanceSimulation(s1, 20.0, (t) => ({ ...idealRhythmInput(t), w: t < 10 ? idealRhythmInput(t).w : false }));
  advanceSimulation(s2, 20.0, (t) => ({ ...idealRhythmInput(t), w: t < 10 ? idealRhythmInput(t).w : false }));
  assert.deepEqual(s1, s2);
});
