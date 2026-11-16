/**
 * Deterministic headless race runner, state helpers, and telemetry collector for node:test.
 */

import assert from 'node:assert/strict';
import { PHYSICS_CONFIG } from '../../src/config/physics.js';
import { createInitialState, stepSimulation } from '../../src/physics/simulation.js';

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

export function createTestState(overrides = {}, params = PHYSICS_CONFIG) {
  return createInitialState(params, overrides);
}

export function advanceSimulation(state, durationSec, inputOrFn, params = PHYSICS_CONFIG, onStep = null) {
  const dt = params.fixedDt;
  const steps = Math.round(durationSec / dt);
  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const input = typeof inputOrFn === 'function' ? inputOrFn(t, state, i) : inputOrFn;
    stepSimulation(state, input, dt, params);
    if (onStep) {
      onStep(t, state, input, dt, i);
    }
  }
  return state;
}

export function idealRhythmInput(t) {
  const period = 60 / 32; // 1.875 s (32 spm)
  const driveDur = period / 3; // 0.625 s
  const legLead = 0.075; // 75 ms
  const phase = t % period;

  const p = phase < driveDur - 0.04;
  const qw = phase >= legLead && phase < driveDur;
  const o = phase >= driveDur + 0.03 && phase < period - 0.06;

  return { q: qw, w: qw, o, p };
}

export function assertClose(actual, expected, tol = 1e-6, message = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${message ? message + ': ' : ''}expected ${actual} to be within ${tol} of ${expected}`
  );
}

export function runHeadlessRace({
  inputFn,
  maxTime = 180,
  dt = PHYSICS_CONFIG.fixedDt,
  params = PHYSICS_CONFIG,
  overrides = {},
  onStep = null
}) {
  const state = createInitialState(params, overrides);
  const steps = Math.ceil(maxTime / dt);

  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const prev = {
      seatPos: state.rower.seatPos,
      torsoAngle: state.rower.torsoAngle,
      nearAngle: state.oars.near.angle,
      farAngle: state.oars.far.angle,
      nearDepth: state.oars.near.depth,
      farDepth: state.oars.far.depth,
      speed: state.boat.speed
    };

    const input = inputFn(t, state, i);
    stepSimulation(state, input, dt, params);

    if (onStep) {
      onStep(t, state, prev, input, dt);
    }

    if (state.raceState === 'finished' || state.raceState === 'capsized') {
      break;
    }
  }

  return {
    state,
    finishTime: state.raceTime,
    penalisedTime: state.penalisedTime,
    maxLateralDrift: state.boat.maxLateralDrift,
    finalHeading: state.boat.heading,
    peakBalance: state.balance.peakAbsRoll,
    capsized: state.balance.capsized,
    finished: state.raceState === 'finished',
    distance: state.boat.distance
  };
}
