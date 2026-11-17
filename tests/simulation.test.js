import test from 'node:test';
import assert from 'node:assert/strict';

import { PHYSICS_CONFIG } from '../src/config/physics.js';
import { createEmptyInput } from '../src/config/controls.js';
import { createInitialState, stepSimulation } from '../src/physics/simulation.js';
import { formatTime, runHeadlessRace } from './helpers/runner.js';
import { createPrng } from './helpers/prng.js';
import { STEERING_CONFIG } from '../src/config/steering.js';
import { evaluateSteeringHint, getDriftSeverity, getHeadingStatus, SteeringHintController } from '../src/ui/steeringFeedback.js';

function logReport(name, result, expectedOutcomeMet) {
  console.log(
    `[REPORT] ${name} | finish=${result.finished ? formatTime(result.finishTime) : 'DNF (' + result.distance.toFixed(1) + 'm)'}` +
    ` | pen=${formatTime(result.penalisedTime)}` +
    ` | maxDrift=${result.maxLateralDrift.toFixed(3)}m` +
    ` | finalHeading=${result.finalHeading.toFixed(3)}rad` +
    ` | peakRoll=${result.peakBalance.toFixed(4)}rad` +
    ` | capsized=${result.capsized}` +
    ` | pass=${expectedOutcomeMet}`
  );
}

/**
 * Ideal rhythm script: ~32 spm (period 1.875s), drive:recovery ~ 1:2,
 * legs (P) leading oars (Q/W) by 75 ms.
 */
function idealRhythmInput(t) {
  const period = 60 / 32; // 1.875 s
  const driveDur = period / 3; // 0.625 s
  const legLead = 0.075; // 75 ms
  const phase = t % period;

  const p = phase < driveDur - 0.04;
  const qw = phase >= legLead && phase < driveDur;
  const o = phase >= driveDur + 0.03 && phase < period - 0.06;

  return { q: qw, w: qw, o, p };
}

test('(a1) Ideal rhythm completes 500m at or slightly under 1:35 with good balance and low drift', () => {
  let timeTo3 = null;
  let timeTo5 = null;
  let peakSpeed = 0;
  let peakSpeedTime = 0;
  let peakSpeedDist = 0;

  const result = runHeadlessRace({
    inputFn: idealRhythmInput,
    maxTime: 130,
    onStep: (_t, s) => {
      if (timeTo3 === null && s.boat.speed >= 3.0) {
        timeTo3 = s.raceTime;
      }
      if (timeTo5 === null && s.boat.speed >= 5.0) {
        timeTo5 = s.raceTime;
      }
      if (s.boat.speed > peakSpeed) {
        peakSpeed = s.boat.speed;
        peakSpeedTime = s.raceTime;
        peakSpeedDist = s.boat.distance;
      }
    }
  });

  const ok =
    result.finished &&
    result.finishTime <= 96.5 &&
    !result.capsized &&
    result.maxLateralDrift < 1.0 &&
    result.peakBalance < 0.2;

  console.log(
    `[LAUNCH BASELINE] t3ms=${timeTo3 !== null ? timeTo3.toFixed(2) + 's' : 'never'}` +
    ` | t5ms=${timeTo5 !== null ? timeTo5.toFixed(2) + 's' : 'never'}` +
    ` | peak=${peakSpeed.toFixed(2)}m/s @ t=${peakSpeedTime.toFixed(2)}s, d=${peakSpeedDist.toFixed(1)}m`
  );
  logReport('(a1) Ideal rhythm (32 spm)', result, ok);
  assert.equal(result.finished, true, 'Boat should finish 500m');
  assert.equal(result.capsized, false, 'Boat should not capsize');
  assert.ok(result.finishTime <= 96.5, `Expected finish <= 96.5s, got ${result.finishTime.toFixed(2)}s`);
  assert.ok(result.maxLateralDrift < 1.0, `Expected drift < 1.0m, got ${result.maxLateralDrift.toFixed(3)}m`);
  assert.ok(result.peakBalance < 0.2, `Expected peak roll < 0.2 rad, got ${result.peakBalance.toFixed(4)}`);
});

test('(a2) Competent player with seeded timing jitter finishes around 1:45-2:30', () => {
  const rng = createPrng(42);
  let cycleIdx = -1;
  let qLag = 0;
  let wLag = 0;
  let pDelay = 0;
  const strokePeriod = 3.6;

  const result = runHeadlessRace({
    inputFn: (t, s) => {
      const idx = Math.floor(t / strokePeriod);
      if (idx !== cycleIdx) {
        cycleIdx = idx;
        qLag = (rng() - 0.5) * 0.10;
        wLag = (rng() - 0.5) * 0.10;
        pDelay = 0.08 + (rng() - 0.5) * 0.08;
      }
      // Mild human-like steering reflex to keep roughly on course
      const steer = Math.max(-0.08, Math.min(0.08, s.boat.heading * 0.4));
      const phase = t % strokePeriod;
      const driveDur = 0.64;
      return {
        p: phase >= pDelay && phase < driveDur + 0.04,
        q: phase >= 0.14 + qLag && phase < driveDur + qLag * 0.5 - steer,
        w: phase >= 0.14 + wLag && phase < driveDur + wLag * 0.5 + steer,
        o: phase >= driveDur + 0.12 && phase < strokePeriod - 0.1
      };
    },
    maxTime: 180
  });

  const ok = result.finished && result.finishTime >= 105 && result.finishTime <= 150 && !result.capsized;
  logReport('(a2) Competent jittered', result, ok);
  assert.equal(result.finished, true, 'Competent jittered script should finish 500m');
  assert.equal(result.capsized, false, 'Competent jittered script should not capsize');
  assert.ok(result.finishTime >= 105 && result.finishTime <= 150, `Expected 105-150s, got ${result.finishTime.toFixed(2)}s`);
});

test('(b) Key mashing is clearly slower than ideal rhythm or capsizes', () => {
  const rng = createPrng(999);
  let holdQ = false;
  let holdW = false;
  let holdO = false;
  let holdP = false;

  const result = runHeadlessRace({
    inputFn: (_t, _s, stepIdx) => {
      if (stepIdx % 11 === 0) {
        holdQ = rng() > 0.45;
        holdW = rng() > 0.45;
        holdO = rng() > 0.5;
        holdP = rng() > 0.5;
      }
      return { q: holdQ, w: holdW, o: holdO, p: holdP };
    },
    maxTime: 110
  });

  const ok = result.capsized || !result.finished || result.finishTime > 105;
  logReport('(b) Key mashing', result, ok);
  assert.equal(ok, true, 'Key mashing must be much slower than ideal rhythm or capsize');
});

test('(c) One-oar rowing causes significant yaw and lateral drift', () => {
  const result = runHeadlessRace({
    inputFn: (t) => {
      const base = idealRhythmInput(t);
      return { q: base.q, w: false, o: base.o, p: base.p };
    },
    maxTime: 25
  });

  const ok = result.maxLateralDrift > 2.0 && Math.abs(result.finalHeading) > 0.4;
  logReport('(c) One-oar rowing (Q only)', result, ok);

  assert.ok(result.maxLateralDrift > 2.0, `Expected significant lateral drift > 2.0m, got ${result.maxLateralDrift.toFixed(3)}m`);
  assert.ok(Math.abs(result.finalHeading) > 0.4, `Expected significant yaw |heading| > 0.4 rad, got ${result.finalHeading.toFixed(3)}rad`);
});

test('(d) No input from 4 m/s decays smoothly and monotonically while staying upright', () => {
  let monotonic = true;
  const result = runHeadlessRace({
    inputFn: () => createEmptyInput(),
    maxTime: 20,
    overrides: {
      boat: { vx: 4.0, speed: 4.0, longSpeed: 4.0 }
    },
    onStep: (_t, state, prev) => {
      if (state.boat.speed > prev.speed + 1e-9) {
        monotonic = false;
      }
    }
  });

  const ok = monotonic && !result.capsized && result.state.boat.speed < 2.0 && result.peakBalance < 0.01;
  logReport('(d) No input coasting from 4 m/s', result, ok);

  assert.equal(monotonic, true, 'Speed must decay monotonically');
  assert.equal(result.capsized, false, 'Boat must stay upright');
  assert.ok(result.state.boat.speed < 2.0, `Expected speed to decay below 2.0 m/s, got ${result.state.boat.speed.toFixed(3)}`);
  assert.ok(result.peakBalance < 0.01, `Expected near-zero roll, got ${result.peakBalance.toFixed(5)}`);
});

test('(e) Determinism: two identical runs produce bit-identical results', () => {
  const inputFn = (t) => {
    const base = idealRhythmInput(t);
    const extraW = Math.floor(t * 2) % 3 === 0 ? base.w : false;
    return { ...base, w: extraW };
  };

  const r1 = runHeadlessRace({ inputFn, maxTime: 30 });
  const r2 = runHeadlessRace({ inputFn, maxTime: 30 });

  logReport('(e) Determinism', r1, true);
  assert.deepEqual(r1.state, r2.state, 'Identical runs must yield identical final state');
});

test('(f) Numerical sanity: no NaN, Infinity, or runaway values under extreme inputs', () => {
  let sane = true;
  const result = runHeadlessRace({
    inputFn: (_t, _state, stepIdx) => ({
      q: stepIdx % 7 < 4,
      w: stepIdx % 5 < 2,
      o: stepIdx % 3 === 0,
      p: stepIdx % 4 < 2
    }),
    maxTime: 120,
    onStep: (_t, s) => {
      const nums = [
        s.boat.x, s.boat.y, s.boat.vx, s.boat.vy, s.boat.heading, s.boat.yawRate,
        s.rower.seatPos, s.rower.seatVel, s.rower.torsoAngle, s.rower.torsoVel,
        s.oars.near.angle, s.oars.near.angularVelocity, s.oars.near.depth,
        s.oars.far.angle, s.oars.far.angularVelocity, s.oars.far.depth,
        s.balance.roll, s.balance.rollRate, s.fatigue.level
      ];
      for (const n of nums) {
        if (!Number.isFinite(n) || Math.abs(n) > 1e5) {
          sane = false;
        }
      }
    }
  });

  logReport('(f) Numerical sanity', result, sane);
  assert.equal(sane, true, 'All state values must remain finite and bounded');
});

test('(g) Joint continuity: no joint moves faster than maxJointSpeed * dt on any step', () => {
  let continuous = true;
  let worstRatio = 0;

  const result = runHeadlessRace({
    inputFn: (_t, _s, idx) => ({
      q: (idx % 40) < 20,
      w: ((idx + 10) % 40) < 20,
      o: (idx % 30) < 15,
      p: ((idx + 5) % 30) < 15
    }),
    maxTime: 15,
    onStep: (_t, s, prev, _input, dt) => {
      const checks = [
        [Math.abs(s.rower.seatPos - prev.seatPos), PHYSICS_CONFIG.maxSeatSpeed * dt],
        [Math.abs(s.rower.torsoAngle - prev.torsoAngle), PHYSICS_CONFIG.maxTorsoAngularSpeed * dt],
        [Math.abs(s.oars.near.angle - prev.nearAngle), PHYSICS_CONFIG.maxOarAngularSpeed * dt],
        [Math.abs(s.oars.far.angle - prev.farAngle), PHYSICS_CONFIG.maxOarAngularSpeed * dt],
        [Math.abs(s.oars.near.depth - prev.nearDepth), PHYSICS_CONFIG.maxBladeDepthSpeed * dt],
        [Math.abs(s.oars.far.depth - prev.farDepth), PHYSICS_CONFIG.maxBladeDepthSpeed * dt]
      ];
      for (const [delta, limit] of checks) {
        const ratio = delta / limit;
        if (ratio > worstRatio) worstRatio = ratio;
        if (delta > limit + 1e-12) {
          continuous = false;
        }
      }
    }
  });

  logReport(`(g) Joint continuity (maxRatio=${worstRatio.toFixed(4)})`, result, continuous);
  assert.equal(continuous, true, 'No joint delta may exceed maxSpeed * dt');
});

test('(h) Crab: late release triggers crab with speed drop, yaw/balance spike, and is recoverable', () => {
  let crabTriggered = false;
  let speedBeforeCrab = 0;
  let speedAfterCrab = 0;
  let yawAtCrab = 0;

  const result = runHeadlessRace({
    inputFn: (t, s) => {
      // Build speed for 4s, then hold Q late at finish (t=4..5.2) to catch a crab,
      // then release Q at t=5.2 to recover.
      if (t < 3.75) {
        return idealRhythmInput(t);
      }
      if (t < 4.5) {
        return { q: true, w: true, o: false, p: true };
      }
      if (t < 5.2) {
        // Late release on near oar (Q still held while boat glides & O starts recovery)
        return { q: true, w: false, o: true, p: false };
      }
      // Recover by releasing Q and lifting blade out
      return { q: false, w: false, o: false, p: false };
    },
    maxTime: 7.5,
    onStep: (t, s) => {
      if (t > 3.9 && t < 4.2 && s.boat.speed > speedBeforeCrab) {
        speedBeforeCrab = s.boat.speed;
      }
      if (s.oars.near.crabSeverity > 0.2 && !crabTriggered) {
        crabTriggered = true;
        speedAfterCrab = s.boat.speed;
      }
      if (crabTriggered && Math.abs(s.boat.yawRate) > Math.abs(yawAtCrab)) {
        yawAtCrab = s.boat.yawRate;
      }
    }
  });

  const recovered = result.state.oars.near.crabSeverity < 0.05 && !result.capsized;
  const ok = crabTriggered && result.state.boat.speed < speedBeforeCrab && Math.abs(yawAtCrab) > 0.2 && result.peakBalance > 0.05 && recovered;
  logReport(`(h) Crab & recovery (crabs=${result.state.oars.near.crabCount})`, result, ok);

  assert.equal(crabTriggered, true, 'Late release should trigger a crab');
  assert.ok(result.state.boat.speed < speedBeforeCrab, 'Crab should cause speed drop');
  assert.ok(Math.abs(yawAtCrab) > 0.2, `Crab should cause yaw spike, got ${yawAtCrab.toFixed(3)}`);
  assert.ok(result.peakBalance > 0.05, `Crab should disturb balance, got ${result.peakBalance.toFixed(4)}`);
  assert.equal(recovered, true, 'Releasing/lifting blade should recover from crab without auto-capsizing');
});

test('(i) Capsize: extreme torso lean/instability capsizes in the direction of the roll', () => {
  // Positive initial roll bias + sustained extreme torso lean with no outrigger blades
  const posState = createInitialState(PHYSICS_CONFIG);
  posState.balance.roll = 0.24;
  posState.balance.rollRate = 0.45;

  for (let i = 0; i < 120 * 5; i++) {
    // Full torso fold/open cycle every ~0.6s with no blades in water
    const holdO = (i % 140) < 70;
    stepSimulation(posState, { q: false, w: false, o: holdO, p: !holdO }, PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
    if (posState.balance.capsized) break;
  }

  const negState = createInitialState(PHYSICS_CONFIG);
  negState.balance.roll = -0.24;
  negState.balance.rollRate = -0.45;
  for (let i = 0; i < 120 * 5; i++) {
    const holdO = (i % 140) < 70;
    stepSimulation(negState, { q: false, w: false, o: holdO, p: !holdO }, PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
    if (negState.balance.capsized) break;
  }

  const ok = posState.balance.capsized && posState.balance.capsizeDir === 1 && negState.balance.capsized && negState.balance.capsizeDir === -1;
  console.log(`[REPORT] (i) Capsize direction | posDir=${posState.balance.capsizeDir} | negDir=${negState.balance.capsizeDir} | pass=${ok}`);

  assert.equal(posState.balance.capsized, true, 'Positive roll instability should capsize');
  assert.equal(posState.balance.capsizeDir, 1, 'Should capsize in +1 direction');
  assert.equal(negState.balance.capsized, true, 'Negative roll instability should capsize');
  assert.equal(negState.balance.capsizeDir, -1, 'Should capsize in -1 direction');
});

test('(j) Boundary penalty: one crossing gives +3s once, re-arms only after returning 1m inside', () => {
  const s = createInitialState(PHYSICS_CONFIG);
  const dt = PHYSICS_CONFIG.fixedDt;
  const empty = createEmptyInput();

  // Start timer
  stepSimulation(s, { ...empty, p: true }, dt, PHYSICS_CONFIG);

  // Move outside +6m boundary -> should trigger 1 penalty
  s.boat.y = 6.2;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  assert.equal(s.penaltyCount, 1, 'Crossing >6m should incur 1 penalty');

  // Dip slightly inside to 5.4m (still within 1m of boundary) and cross again -> should NOT re-trigger
  s.boat.y = 5.4;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  s.boat.y = 6.3;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  assert.equal(s.penaltyCount, 1, 'Should not re-arm before returning 1m inside (|y| <= 5.0m)');

  // Return >= 1m inside (|y| <= 5.0m) -> re-arms, then cross again -> 2nd penalty
  s.boat.y = 4.9;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  s.boat.y = 6.2;
  stepSimulation(s, empty, dt, PHYSICS_CONFIG);
  assert.equal(s.penaltyCount, 2, 'Should incur 2nd penalty after re-arming at <= 5.0m');
  assert.ok(Math.abs((s.penalisedTime - s.raceTime) - 6.0) < 1e-9, 'Penalised time should include 6.0s');

  console.log(`[REPORT] (j) Boundary penalty | penalties=${s.penaltyCount} | extraTime=${(s.penalisedTime - s.raceTime).toFixed(1)}s | pass=true`);
});

test('(k) Steering feedback matches one-oar physics yaw and corrective oar reverses yaw', () => {
  // 1. Near oar only (Q) -> turns negative heading (top ↑)
  const nearOnly = runHeadlessRace({
    inputFn: (t) => {
      const base = idealRhythmInput(t);
      return { q: base.q, w: false, o: base.o, p: base.p };
    },
    maxTime: 1.8
  });
  assert.ok(nearOnly.finalHeading < -0.1, `Near oar only should turn negative (top), got ${nearOnly.finalHeading.toFixed(3)}`);
  assert.equal(getHeadingStatus(nearOnly.finalHeading).label, 'Veering top ↑');

  const nearHint = evaluateSteeringHint(nearOnly.state.boat);
  assert.equal(nearHint.correctiveOar, 'far', 'Veering top must recommend far oar (W)');
  assert.ok(nearHint.message.includes('W'), 'Hint must explicitly name key W');

  // 2. Far oar only (W) -> turns positive heading (bottom ↓)
  const farOnly = runHeadlessRace({
    inputFn: (t) => {
      const base = idealRhythmInput(t);
      return { q: false, w: base.w, o: base.o, p: base.p };
    },
    maxTime: 1.8
  });
  assert.ok(farOnly.finalHeading > 0.1, `Far oar only should turn positive (bottom), got ${farOnly.finalHeading.toFixed(3)}`);
  assert.equal(getHeadingStatus(farOnly.finalHeading).label, 'Veering bottom ↓');

  const farHint = evaluateSteeringHint(farOnly.state.boat);
  assert.equal(farHint.correctiveOar, 'near', 'Veering bottom must recommend near oar (Q)');
  assert.ok(farHint.message.includes('Q'), 'Hint must explicitly name key Q');

  // 3. Verify Sideways! state (>= 45 deg)
  assert.equal(getHeadingStatus(-0.85).label, 'Sideways!');
  const sidewaysHint = evaluateSteeringHint({ heading: -0.85, y: 0, vy: 0 });
  assert.equal(sidewaysHint.priority, 3);
  assert.equal(sidewaysHint.correctiveOar, 'far');
  assert.ok(sidewaysHint.message.startsWith('Sideways!'));

  // 4. Verify applying the recommended corrective oar reverses yaw
  const correctedState = nearOnly.state;
  const headingBefore = correctedState.boat.heading;
  for (let i = 0; i < 120 * 3; i++) {
    const t = i * PHYSICS_CONFIG.fixedDt;
    const base = idealRhythmInput(t);
    stepSimulation(correctedState, { q: false, w: base.w, o: base.o, p: base.p }, PHYSICS_CONFIG.fixedDt, PHYSICS_CONFIG);
  }
  assert.ok(
    correctedState.boat.heading > headingBefore,
    `Recommended far oar must increase heading from ${headingBefore.toFixed(3)}, got ${correctedState.boat.heading.toFixed(3)}`
  );

  // 5. Verify status, severity thresholds, persistence, and hysteresis
  assert.equal(getHeadingStatus(0).label, 'Straight');
  assert.equal(getDriftSeverity(1.5), 'green');
  assert.equal(getDriftSeverity(4.0), 'amber');
  assert.equal(getDriftSeverity(5.5), 'red');

  const ctrl = new SteeringHintController(STEERING_CONFIG);
  const s = createInitialState(PHYSICS_CONFIG);
  s.boat.heading = -0.12;
  // Should not show immediately before hintPersistInSec (0.35s)
  assert.equal(ctrl.update(s, 0.1), null);
  // After persisting >= 0.35s, hint appears
  const h1 = ctrl.update(s, 0.3);
  assert.equal(h1.correctiveOar, 'far');
  // Cannot flip directly to opposite direction within 1.0s
  s.boat.heading = 0.15;
  const hNoFlip = ctrl.update(s, 0.2);
  assert.equal(hNoFlip.correctiveOar, 'far');
  // Returns to neutral only after holdTimer expires AND heading recovers inside exit threshold
  s.boat.heading = 0;
  const hHeld = ctrl.update(s, 0.2);
  assert.equal(hHeld.correctiveOar, 'far');
  const hCleared = ctrl.update(s, 0.8);
  assert.equal(hCleared, null);

  console.log(`[REPORT] (k) Steering feedback | nearHdg=${nearOnly.finalHeading.toFixed(3)} (rec=${nearHint.correctiveOar}) | farHdg=${farOnly.finalHeading.toFixed(3)} (rec=${farHint.correctiveOar}) | pass=true`);
});

test('(l) Countdown allows joint setup while gating propulsion and race timer until first input after Go', () => {
  const s = createInitialState(PHYSICS_CONFIG, { raceState: 'countdown' });
  const dt = PHYSICS_CONFIG.fixedDt;

  // Hold Q, W, P during countdown for 0.5s
  for (let i = 0; i < 60; i++) {
    stepSimulation(s, { q: true, w: true, o: false, p: true }, dt, PHYSICS_CONFIG);
  }
  assert.ok(s.rower.seatPos > 0.1, 'Seat must respond during countdown');
  assert.ok(s.oars.near.depth > 0.1, 'Blade depth must respond during countdown');
  assert.equal(s.telemetry.totalPropulsion, 0, 'Propulsion must be disabled during countdown');
  assert.equal(s.raceTime, 0, 'Timer must stay 0 during countdown');
  assert.equal(s.boat.distance, 0, 'Boat must remain at 0m during countdown');

  // Transition to racing (Go), but no input yet -> timer must still stay 0
  s.raceState = 'racing';
  for (let i = 0; i < 30; i++) {
    stepSimulation(s, createEmptyInput(), dt, PHYSICS_CONFIG);
  }
  assert.equal(s.raceTime, 0, 'Timer must wait for first rowing input after Go');

  // First rowing input starts timer
  stepSimulation(s, { q: true, w: true, o: false, p: true }, dt, PHYSICS_CONFIG);
  assert.ok(s.timerStarted, 'Timer should start on first rowing input');
  assert.ok(s.raceTime > 0, 'Race time should advance after first input');
});
