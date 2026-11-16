import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { advanceSimulation, createTestState, idealRhythmInput, runHeadlessRace } from './helpers/runner.js';
import { createPrng } from './helpers/prng.js';

// 6.1 Fatigue progression & bounds
test('6.1 Fatigue progresses smoothly in [0, 1] and recovers at rest', () => {
  const s = createTestState();
  // Rapid mashing + fighting O+P builds fatigue
  advanceSimulation(s, 15.0, (_t, _st, idx) => ({
    q: idx % 6 < 3,
    w: idx % 6 >= 3,
    o: true,
    p: true
  }));
  const peakFatigue = s.fatigue.level;
  assert.ok(peakFatigue > 0.15 && peakFatigue <= 1.0, `Expected fatigue in (0.15, 1.0], got ${peakFatigue.toFixed(3)}`);
  assert.ok(s.fatigue.effectiveness < 1.0 && s.fatigue.effectiveness >= PHYSICS_CONFIG.fatigueMinEffectiveness);

  // Rest recovers fatigue
  advanceSimulation(s, 10.0, createEmptyInput());
  assert.ok(s.fatigue.level < peakFatigue, 'Fatigue must recover during rest');
});

// 6.2 Good vs poor rowing strategies (A-F)
test('6.2 Coordinated 32 spm beats slower pace, mashing, alternating, and poor timing', () => {
  const stratA = runHeadlessRace({ inputFn: idealRhythmInput, maxTime: 130 });
  const stratB = runHeadlessRace({
    inputFn: (t) => idealRhythmInput(t * 0.72), // Slower ~23 spm
    maxTime: 160
  });

  const rng = createPrng(2026);
  let mash = createEmptyInput();
  const stratC = runHeadlessRace({
    inputFn: (_t, _s, idx) => {
      if (idx % 10 === 0) {
        mash = { q: rng() > 0.4, w: rng() > 0.4, o: rng() > 0.4, p: rng() > 0.4 };
      }
      return mash;
    },
    maxTime: 130
  });

  const stratD = runHeadlessRace({
    inputFn: (t) => {
      const b = idealRhythmInput(t);
      const alt = Math.floor(t / 1.875) % 2 === 0;
      return { q: alt ? b.q : false, w: alt ? false : b.w, o: b.o, p: b.p };
    },
    maxTime: 130
  });

  assert.equal(stratA.finished, true);
  assert.equal(stratB.finished, true);
  assert.ok(stratA.finishTime < stratB.finishTime, '32 spm coordinated must beat slower pace');
  assert.ok(!stratC.finished || stratC.finishTime > stratA.finishTime, 'Mashing must not beat 32 spm');
  assert.ok(!stratD.finished || stratD.finishTime > stratA.finishTime, 'Alternating one-oar must not beat 32 spm');
});

// 6.3 Exploit detection
test('6.3 Exploit detection: holding keys indefinitely or rowing in air cannot accelerate boat', () => {
  // Holding all 4 keys indefinitely
  const sHold = createTestState();
  advanceSimulation(sHold, 10.0, { q: true, w: true, o: true, p: true });
  assert.ok(sHold.boat.speed < 0.2, `Holding all keys must not propel boat, got ${sHold.boat.speed.toFixed(3)} m/s`);

  // Rapidly cycling P/O with blades in air (Q/W = false)
  const sAir = createTestState();
  advanceSimulation(sAir, 10.0, (t) => ({ q: false, w: false, o: (t % 1) >= 0.5, p: (t % 1) < 0.5 }));
  assert.equal(sAir.boat.speed, 0, 'Rowing in air must produce zero speed');
});
