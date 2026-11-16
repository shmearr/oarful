import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { formatTime, idealRhythmInput, runHeadlessRace } from './helpers/runner.js';

// Scenario A: Coordinated rowing 32 SPM over 500m
test('9.A Benchmark: Coordinated 32 SPM 500m sprint', () => {
  const milestones = { t1: null, t2: null, t3: null, t4: null, t5: null };
  let peakSpeed = 0;
  let peakTime = 0;
  let peakDist = 0;
  let v100 = null;
  let v250 = null;
  let v500 = null;

  const res = runHeadlessRace({
    inputFn: idealRhythmInput,
    maxTime: 130,
    onStep: (_t, s) => {
      const v = s.boat.speed;
      if (milestones.t1 === null && v >= 1) milestones.t1 = s.raceTime;
      if (milestones.t2 === null && v >= 2) milestones.t2 = s.raceTime;
      if (milestones.t3 === null && v >= 3) milestones.t3 = s.raceTime;
      if (milestones.t4 === null && v >= 4) milestones.t4 = s.raceTime;
      if (milestones.t5 === null && v >= 5) milestones.t5 = s.raceTime;
      if (v > peakSpeed) {
        peakSpeed = v;
        peakTime = s.raceTime;
        peakDist = s.boat.distance;
      }
      if (v100 === null && s.boat.distance >= 100) v100 = v;
      if (v250 === null && s.boat.distance >= 250) v250 = v;
      if (v500 === null && s.boat.distance >= 500) v500 = v;
    }
  });

  console.log(
    `[BENCH 9.A] t1=${milestones.t1?.toFixed(2)}s t2=${milestones.t2?.toFixed(2)}s t3=${milestones.t3?.toFixed(2)}s ` +
    `t4=${milestones.t4?.toFixed(2)}s t5=${milestones.t5?.toFixed(2)}s | peak=${peakSpeed.toFixed(2)}m/s @ ${peakTime.toFixed(2)}s (${peakDist.toFixed(1)}m) | ` +
    `v100=${v100?.toFixed(2)} v250=${v250?.toFixed(2)} v500=${v500?.toFixed(2)} | finish=${formatTime(res.finishTime)}`
  );
  assert.equal(res.finished, true);
  assert.equal(res.capsized, false);
});

// Scenarios B & C: Near oar only vs Far oar only
test('9.B & 9.C Benchmark: Near-only vs Far-only produce symmetric opposite deviation', () => {
  const near = runHeadlessRace({
    inputFn: (t) => ({ ...idealRhythmInput(t), w: false }),
    maxTime: 10
  });
  const far = runHeadlessRace({
    inputFn: (t) => ({ ...idealRhythmInput(t), q: false }),
    maxTime: 10
  });
  assert.ok(near.finalHeading < -1.0);
  assert.ok(far.finalHeading > 1.0);
  assert.ok(Math.abs(near.finalHeading + far.finalHeading) < 1e-6);
});

// Scenario D: Counter-oar manoeuvre
test('9.D Benchmark: Counter-oar rotates significantly with reduced forward progress', () => {
  const coord = runHeadlessRace({ inputFn: idealRhythmInput, maxTime: 6 });
  const counter = runHeadlessRace({
    inputFn: (t) => ({ q: (t % 1.875) < 0.625, w: true, o: false, p: (t % 1.875) < 0.625 }),
    maxTime: 6
  });
  assert.ok(Math.abs(counter.finalHeading) > 0.5);
  assert.ok(counter.distance < coord.distance);
});

// Scenario E: Poor coordination
test('9.E Benchmark: Poor coordination is slower than coordinated rowing', () => {
  const coord = runHeadlessRace({ inputFn: idealRhythmInput, maxTime: 15 });
  const poor = runHeadlessRace({
    inputFn: (t) => {
      const b = idealRhythmInput(t);
      return { q: b.o, w: b.o, o: b.o, p: b.p };
    },
    maxTime: 15
  });
  assert.ok(poor.distance < coord.distance);
});

// Scenario F: No input
test('9.F Benchmark: No input from 4 m/s loses speed without spontaneous rotation', () => {
  const res = runHeadlessRace({
    inputFn: () => createEmptyInput(),
    maxTime: 10,
    overrides: { boat: { vx: 4.0, speed: 4.0, longSpeed: 4.0 } }
  });
  assert.ok(res.state.boat.speed < 4.0);
  assert.equal(res.finalHeading, 0);
});
