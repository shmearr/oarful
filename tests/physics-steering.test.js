import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { advanceSimulation, createTestState, idealRhythmInput } from './helpers/runner.js';

// 4.1 Symmetrical rowing
test('4.1 Symmetrical rowing cancels net steering torque and keeps heading/drift near zero', () => {
  const s = createTestState();
  let maxForceDiff = 0;
  advanceSimulation(s, 10.0, idealRhythmInput, PHYSICS_CONFIG, (_t, st) => {
    const diff = Math.abs(st.oars.near.propulsionForce - st.oars.far.propulsionForce);
    if (diff > maxForceDiff) maxForceDiff = diff;
  });
  assert.ok(maxForceDiff < 1e-9, `Expected symmetric oar forces, got maxDiff=${maxForceDiff}`);
  assert.ok(Math.abs(s.boat.heading) < 1e-9, 'Heading must remain 0 under symmetric inputs');
  assert.ok(Math.abs(s.boat.y) < 1e-9, 'Lateral drift must remain 0 under symmetric inputs');
});

// 4.2 Asymmetrical rowing
test('4.2 Asymmetrical rowing: reversing asymmetry reverses steering direction', () => {
  const sNear = createTestState();
  advanceSimulation(sNear, 2.0, (t) => ({ ...idealRhythmInput(t), w: false }));

  const sFar = createTestState();
  advanceSimulation(sFar, 2.0, (t) => ({ ...idealRhythmInput(t), q: false }));

  assert.ok(sNear.boat.heading < -0.2, 'Near-only must turn negative');
  assert.ok(sFar.boat.heading > 0.2, 'Far-only must turn positive');
  assert.ok(Math.abs(sNear.boat.heading + sFar.boat.heading) < 1e-6, 'Opposite asymmetries must be equal and opposite');
});

// 4.3 Counter-oar / one-oar spin manoeuvre (note: both oars share P/O body extension)
test('4.3 One-oar drive rotates boat and angular momentum decays after release', () => {
  const sSpin = createTestState({ boat: { vx: 2.0, speed: 2.0, longSpeed: 2.0 } });
  // Drive near oar (Q + P) for 0.45s while far oar (W) is out of water
  advanceSimulation(sSpin, 0.45, (t) => ({ q: t > 0.05, w: false, o: false, p: true }));
  const rotSpeed = Math.abs(sSpin.boat.yawRate);
  assert.ok(rotSpeed > 0.15, `One-oar drive should generate meaningful yaw rate, got ${rotSpeed.toFixed(3)}`);

  // Release all controls: angular momentum continues briefly then decays
  const yawAtRelease = sSpin.boat.yawRate;
  advanceSimulation(sSpin, 2.0, createEmptyInput());
  assert.ok(Math.abs(sSpin.boat.yawRate) < Math.abs(yawAtRelease), 'Angular velocity must decay after release');
  assert.equal(Math.sign(sSpin.boat.yawRate), Math.sign(yawAtRelease), 'Drag must not reverse spin');
});

// 4.4 Heading vs lateral movement independence
test('4.4 Heading and lateral movement are independent state variables', () => {
  // Boat pointing straight (heading=0) while drifting sideways (vy=2.0)
  const s = createTestState({ boat: { vy: 2.0, speed: 2.0, latSpeed: 2.0, heading: 0 } });
  advanceSimulation(s, 1.0, createEmptyInput());
  assert.equal(s.boat.heading, 0, 'Lateral drift alone must not change heading');
  assert.ok(s.boat.y > 0.1, 'Boat should have moved laterally while pointing straight');
});

// 4.5 Rotational drag
test('4.5 Rotational drag smoothly decays initial angular velocity without reversing', () => {
  const s = createTestState({ boat: { yawRate: -1.8 } });
  let prev = Math.abs(s.boat.yawRate);
  let monotonic = true;
  advanceSimulation(s, 3.0, createEmptyInput(), PHYSICS_CONFIG, (_t, st) => {
    if (Math.abs(st.boat.yawRate) > prev + 1e-12 || st.boat.yawRate > 1e-9) {
      monotonic = false;
    }
    prev = Math.abs(st.boat.yawRate);
  });
  assert.equal(monotonic, true, 'Rotational drag must decay smoothly without reversing');
});
