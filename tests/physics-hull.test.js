import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { advanceSimulation, createTestState, idealRhythmInput, runHeadlessRace } from './helpers/runner.js';

// 3.1 Acceleration from rest
test('3.1 Acceleration: coordinated both oars outperforms one oar and poorly timed oars', () => {
  const measureAccel = (inputFn, dur = 10) => {
    const s = createTestState();
    const milestones = { t1: null, t2: null, t3: null, t4: null, t5: null };
    let peakSpeed = 0;
    let peakAccel = 0;
    let prevV = 0;
    advanceSimulation(s, dur, inputFn, PHYSICS_CONFIG, (t, st, _in, dt) => {
      const v = st.boat.speed;
      if (milestones.t1 === null && v >= 1) milestones.t1 = t;
      if (milestones.t2 === null && v >= 2) milestones.t2 = t;
      if (milestones.t3 === null && v >= 3) milestones.t3 = t;
      if (milestones.t4 === null && v >= 4) milestones.t4 = t;
      if (milestones.t5 === null && v >= 5) milestones.t5 = t;
      if (v > peakSpeed) peakSpeed = v;
      const a = (v - prevV) / dt;
      if (a > peakAccel) peakAccel = a;
      prevV = v;
    });
    return { ...milestones, peakSpeed, peakAccel, dist: s.boat.distance };
  };

  const both = measureAccel(idealRhythmInput);
  const nearOnly = measureAccel((t) => ({ ...idealRhythmInput(t), w: false }));
  const farOnly = measureAccel((t) => ({ ...idealRhythmInput(t), q: false }));
  // Poor timing: Q/W pressed during O recovery and released during P drive
  const poor = measureAccel((t) => {
    const b = idealRhythmInput(t);
    return { q: b.o, w: b.o, o: b.o, p: b.p };
  });

  console.log(`[AUDIT 3.1] Both: t1=${both.t1?.toFixed(2)}s t2=${both.t2?.toFixed(2)}s t3=${both.t3?.toFixed(2)}s t4=${both.t4?.toFixed(2)}s t5=${both.t5?.toFixed(2)}s peak=${both.peakSpeed.toFixed(2)}m/s dist=${both.dist.toFixed(1)}m`);
  assert.ok(both.dist > nearOnly.dist && both.dist > farOnly.dist, 'Coordinated both oars must cover more distance than one oar');
  assert.ok(both.peakSpeed > poor.peakSpeed, 'Coordinated rowing must beat poor timing');
});

// 3.2 Momentum and recovery glide
test('3.2 Momentum and recovery: boat glides during recovery and gradually slows without propulsion', () => {
  const s = createTestState({ boat: { vx: 5.0, speed: 5.0, longSpeed: 5.0 } });
  const v0 = s.boat.speed;
  // 0.8s recovery with blades out of water (O held, Q/W released)
  advanceSimulation(s, 0.8, { q: false, w: false, o: true, p: false });
  assert.ok(s.boat.speed > 3.5 && s.boat.speed < v0, `Boat should glide with gradual drag during recovery, got ${s.boat.speed.toFixed(2)} m/s`);

  // Complete cessation of rowing over 15s should decay smoothly toward 0
  advanceSimulation(s, 15.0, createEmptyInput());
  assert.ok(s.boat.speed < 1.6, `Expected speed < 1.6 m/s after 15s coast, got ${s.boat.speed.toFixed(2)} m/s`);
});

// 3.3 Drag validation
test('3.3 Drag validation: lateral drag > longitudinal drag and drag opposes backward movement too', () => {
  // Backward movement (-4 m/s) must decelerate toward 0
  const sBack = createTestState({ boat: { vx: -4.0, speed: 4.0, longSpeed: -4.0 } });
  advanceSimulation(sBack, 3.0, createEmptyInput());
  assert.ok(sBack.boat.vx > -4.0 && sBack.boat.vx <= 0, `Backward motion must decelerate toward 0, got ${sBack.boat.vx.toFixed(3)}`);

  // Lateral drag decays faster than longitudinal drag from same 3 m/s
  const sLong = createTestState({ boat: { vx: 3.0, speed: 3.0, longSpeed: 3.0 } });
  const sLat = createTestState({ boat: { vy: 3.0, speed: 3.0, latSpeed: 3.0 } });
  advanceSimulation(sLong, 1.0, createEmptyInput());
  advanceSimulation(sLat, 1.0, createEmptyInput());
  assert.ok(sLat.boat.speed < sLong.boat.speed, 'Lateral drag must slow the boat faster than longitudinal drag');
});
