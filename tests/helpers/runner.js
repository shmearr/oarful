/**
 * Deterministic headless race runner and telemetry collector for node:test.
 */

import { PHYSICS_CONFIG } from '../../src/config/physics.js';
import { createInitialState, stepSimulation } from '../../src/physics/simulation.js';

export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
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
