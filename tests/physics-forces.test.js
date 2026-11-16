import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { stepSimulation } from '../src/physics/simulation.js';
import { advanceSimulation, createTestState, idealRhythmInput } from './helpers/runner.js';

// 2.1 No-input behaviour
test('2.1 No-input from rest: boat remains stationary with zero velocity and roll', () => {
  const s = createTestState();
  advanceSimulation(s, 5.0, createEmptyInput());
  assert.equal(s.boat.speed, 0);
  assert.equal(s.boat.distance, 0);
  assert.equal(s.boat.yawRate, 0);
  assert.equal(s.balance.roll, 0);
});

test('2.1 No-input while moving forward: decelerates monotonically with no spontaneous acceleration', () => {
  const s = createTestState({ boat: { vx: 5.0, speed: 5.0, longSpeed: 5.0 } });
  let prevSpeed = s.boat.speed;
  let monotonic = true;
  advanceSimulation(s, 10.0, createEmptyInput(), PHYSICS_CONFIG, (_t, st) => {
    if (st.boat.speed > prevSpeed + 1e-12 || st.boat.vx < 0) {
      monotonic = false;
    }
    prevSpeed = st.boat.speed;
  });
  assert.equal(monotonic, true, 'Forward speed must decay monotonically without reversing');
  assert.ok(s.boat.speed < 2.2, `Expected significant decay, got ${s.boat.speed.toFixed(3)} m/s`);
});

test('2.1 No-input while moving sideways: lateral velocity gradually decreases without reversing', () => {
  const s = createTestState({ boat: { vy: 2.5, speed: 2.5, latSpeed: 2.5 } });
  let prevLat = Math.abs(s.boat.latSpeed);
  let monotonic = true;
  advanceSimulation(s, 4.0, createEmptyInput(), PHYSICS_CONFIG, (_t, st) => {
    if (Math.abs(st.boat.latSpeed) > prevLat + 1e-12 || st.boat.vy < -1e-9) {
      monotonic = false;
    }
    prevLat = Math.abs(st.boat.latSpeed);
  });
  assert.equal(monotonic, true, 'Lateral speed must decay monotonically without reversing');
  assert.ok(s.boat.latSpeed < 0.25, `Expected lateral speed < 0.25 m/s, got ${s.boat.latSpeed.toFixed(3)}`);
});

test('2.1 No-input while rotating: angular velocity decays smoothly without reversing', () => {
  const s = createTestState({ boat: { yawRate: 1.5 } });
  let prevYaw = Math.abs(s.boat.yawRate);
  let monotonic = true;
  advanceSimulation(s, 4.0, createEmptyInput(), PHYSICS_CONFIG, (_t, st) => {
    if (Math.abs(st.boat.yawRate) > prevYaw + 1e-12 || st.boat.yawRate < -1e-9) {
      monotonic = false;
    }
    prevYaw = Math.abs(st.boat.yawRate);
  });
  assert.equal(monotonic, true, 'Yaw rate must decay monotonically without reversing');
  assert.ok(s.boat.yawRate < 0.8, `Expected yaw rate decay, got ${s.boat.yawRate.toFixed(3)}`);
});

// 2.2 Single-oar propulsion
test('2.2 Near vs far oar drives produce propulsion and opposite yaw', () => {
  const sNear = createTestState();
  advanceSimulation(sNear, 0.8, (t) => ({ q: t > 0.08, w: false, o: false, p: true }));
  assert.ok(sNear.boat.x > -PHYSICS_CONFIG.bowOffset, 'Near oar drive must move boat forward');
  assert.ok(sNear.boat.heading < -0.05, `Near oar drive must produce negative yaw, got ${sNear.boat.heading.toFixed(3)}`);

  const sFar = createTestState();
  advanceSimulation(sFar, 0.8, (t) => ({ q: false, w: t > 0.08, o: false, p: true }));
  assert.ok(sFar.boat.x > -PHYSICS_CONFIG.bowOffset, 'Far oar drive must move boat forward');
  assert.ok(sFar.boat.heading > 0.05, `Far oar drive must produce positive yaw, got ${sFar.boat.heading.toFixed(3)}`);
  assert.ok(Math.abs(sNear.boat.heading + sFar.boat.heading) < 1e-6, 'Near and far yaws must be symmetric');
});

test('2.2 Recovery, stationary underwater, wrong-direction underwater, and air sweep', () => {
  // Oar moving through air (P without Q/W) produces zero propulsion
  const sAir = createTestState();
  let maxAirProp = 0;
  advanceSimulation(sAir, 0.6, { q: false, w: false, o: false, p: true }, PHYSICS_CONFIG, (_t, st) => {
    maxAirProp = Math.max(maxAirProp, Math.abs(st.telemetry.totalPropulsion));
  });
  assert.equal(maxAirProp, 0, 'Moving oars through air must produce zero propulsion');

  // Holding Q/W stationary at rest (no P/O) must not generate continuous positive thrust
  const sStat = createTestState();
  advanceSimulation(sStat, 1.5, { q: true, w: true, o: false, p: false });
  assert.ok(sStat.telemetry.totalPropulsion <= 0.1, `Stationary submerged blades must not generate thrust, got ${sStat.telemetry.totalPropulsion}`);

  // Moving blades in wrong direction underwater (O while Q/W held at speed) produces braking
  const sWrong = createTestState({ boat: { vx: 4.0, speed: 4.0, longSpeed: 4.0 } });
  let minProp = 0;
  advanceSimulation(sWrong, 0.5, { q: true, w: true, o: true, p: false }, PHYSICS_CONFIG, (_t, st) => {
    minProp = Math.min(minProp, st.telemetry.totalPropulsion);
  });
  assert.ok(minProp < -20, `Wrong-direction underwater sweep must brake, got ${minProp.toFixed(1)} N`);
});

// 2.3 Blade immersion and water engagement
test('2.3 Blade depth changes smoothly, engages above threshold, and has no propulsion before engagement', () => {
  const s = createTestState();
  let prevDepth = s.oars.near.depth;
  let maxDelta = 0;
  let propBeforeEngage = 0;

  advanceSimulation(s, 0.4, { q: true, w: true, o: false, p: true }, PHYSICS_CONFIG, (_t, st) => {
    const delta = Math.abs(st.oars.near.depth - prevDepth);
    if (delta > maxDelta) maxDelta = delta;
    prevDepth = st.oars.near.depth;
    if (!st.oars.near.engaged) {
      propBeforeEngage = Math.max(propBeforeEngage, Math.abs(st.oars.near.propulsionForce));
    }
  });

  assert.equal(propBeforeEngage, 0, 'No propulsion before blade engages water');
  assert.ok(maxDelta <= PHYSICS_CONFIG.maxBladeDepthSpeed * PHYSICS_CONFIG.fixedDt + 1e-12, 'Blade depth must change smoothly');
  assert.equal(s.oars.near.engaged, true, 'Blade must engage after holding Q');
});

// 2.4 Force magnitude & ~2,400 N launch thrust investigation
test('2.4 Force magnitude & launch thrust trace from rest', () => {
  const s = createTestState();
  let peakTotalProp = 0;
  let peakAccel = 0;
  let prevSpeed = 0;

  advanceSimulation(s, 1.0, (t) => idealRhythmInput(t), PHYSICS_CONFIG, (_t, st, _in, dt) => {
    if (st.telemetry.totalPropulsion > peakTotalProp) {
      peakTotalProp = st.telemetry.totalPropulsion;
    }
    const accel = (st.boat.speed - prevSpeed) / dt;
    if (accel > peakAccel) peakAccel = accel;
    prevSpeed = st.boat.speed;
    assert.ok(Number.isFinite(st.telemetry.totalPropulsion), 'Propulsion must stay finite');
  });

  console.log(
    `[AUDIT 2.4] Launch peakTotalProp=${peakTotalProp.toFixed(1)} N | peakAccel=${peakAccel.toFixed(2)} m/s²`
  );
  assert.ok(peakTotalProp > 0, 'Peak propulsion must be positive');
});
