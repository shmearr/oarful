/**
 * Pure deterministic simulation step for Oarful.
 * Imports only relative .js modules; no Phaser, no browser globals, no RNG/time.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { clamp, stepSpringDamperJoint } from './joints.js';
import { createOarState, stepOar } from './oars.js';
import { createBoatState, stepHull } from './hull.js';
import { createBalanceState, stepBalance } from './balance.js';
import { createFatigueState, stepFatigue } from './fatigue.js';

export function createInitialState(params = PHYSICS_CONFIG, overrides = {}) {
  const boatOverrides = {
    x: -params.bowOffset,
    ...(overrides.boat || {})
  };
  const state = {
    raceState: 'racing', // 'countdown' | 'racing' | 'capsized' | 'finished'
    elapsedTime: 0,
    raceTime: 0,
    penaltyCount: 0,
    penalisedTime: 0,
    outsideBoundary: false,
    boundaryArmed: true,
    timerStarted: false,
    boat: createBoatState(boatOverrides),
    rower: {
      seatPos: 0,
      seatVel: 0,
      seatAccel: 0,
      torsoAngle: 0,
      torsoVel: 0,
      torsoAccel: 0
    },
    oars: {
      near: createOarState('near', params),
      far: createOarState('far', params)
    },
    balance: createBalanceState(),
    fatigue: createFatigueState(),
    telemetry: {
      coordFactor: 1.0,
      totalPropulsion: 0
    }
  };

  if (overrides.raceState) {
    state.raceState = overrides.raceState;
  }
  if (overrides.timerStarted !== undefined) {
    state.timerStarted = overrides.timerStarted;
  }
  return state;
}

export function cloneState(state) {
  return {
    ...state,
    boat: { ...state.boat },
    rower: { ...state.rower },
    oars: {
      near: { ...state.oars.near },
      far: { ...state.oars.far }
    },
    balance: { ...state.balance },
    fatigue: { ...state.fatigue },
    telemetry: { ...state.telemetry }
  };
}

export function stepSimulation(state, input, dt = PHYSICS_CONFIG.fixedDt, params = PHYSICS_CONFIG) {
  state.elapsedTime += dt;

  // 1. Update seat & torso joints (competing forces when both O and P are held)
  const seatMotorForce = (input.p ? params.seatDriveForce : 0) - (input.o ? params.seatRecoveryForce : 0);
  const seatStep = stepSpringDamperJoint({
    pos: state.rower.seatPos,
    vel: state.rower.seatVel,
    min: params.seatMin,
    max: params.seatMax,
    restPos: 0,
    motorForce: seatMotorForce,
    springK: params.seatSpringK,
    damping: params.seatDamping,
    endStopK: params.seatEndStopK,
    endStopDamp: params.seatEndStopDamp,
    inertia: params.seatMass,
    maxSpeed: params.maxSeatSpeed,
    dt
  });
  state.rower.seatPos = seatStep.pos;
  state.rower.seatVel = seatStep.vel;
  state.rower.seatAccel = seatStep.accel;

  const torsoMotorTorque = (input.p ? params.torsoDriveTorque : 0) - (input.o ? params.torsoRecoveryTorque : 0);
  const torsoStep = stepSpringDamperJoint({
    pos: state.rower.torsoAngle,
    vel: state.rower.torsoVel,
    min: params.torsoMin,
    max: params.torsoMax,
    restPos: 0,
    motorForce: torsoMotorTorque,
    springK: params.torsoSpringK,
    damping: params.torsoDamping,
    endStopK: params.torsoEndStopK,
    endStopDamp: params.torsoEndStopDamp,
    inertia: params.torsoInertia,
    maxSpeed: params.maxTorsoAngularSpeed,
    dt
  });
  state.rower.torsoAngle = torsoStep.pos;
  state.rower.torsoVel = torsoStep.vel;
  state.rower.torsoAccel = torsoStep.accel;

  // 2. Coordination factor from leg/torso drive velocity
  const seatDriveNorm = clamp(state.rower.seatVel / params.coordSeatVelRef, 0, 1);
  const torsoDriveNorm = clamp(state.rower.torsoVel / params.coordTorsoVelRef, 0, 1);
  const driveCoordination = 0.65 * seatDriveNorm + 0.35 * torsoDriveNorm;
  const fatigueEff = stepFatigue(state.fatigue, input, dt, params);
  const coordFactor = (params.coordBaseFactor + params.coordMaxBonus * driveCoordination) * fatigueEff;
  state.telemetry.coordFactor = coordFactor;

  // Propulsion is disabled during countdown or after capsizing
  const canPropel = state.raceState === 'racing' && !state.balance.capsized;

  // 3. Compute target oar angle from rower slide & torso extension (P/O drives the sweep)
  const seatNorm = clamp((state.rower.seatPos - params.seatMin) / (params.seatMax - params.seatMin), 0, 1);
  const torsoNorm = clamp((state.rower.torsoAngle - params.torsoMin) / (params.torsoMax - params.torsoMin), 0, 1);
  const bodyExtension = 0.65 * seatNorm + 0.35 * torsoNorm;
  const targetOarAngle = params.oarCatchAngle + bodyExtension * (params.oarFinishAngle - params.oarCatchAngle);

  // Step both oars independently (Q/W controls blade depth; body extension drives sweep)
  const nearForce = stepOar(
    state.oars.near,
    Boolean(input.q),
    targetOarAngle,
    dt,
    params,
    state.boat.longSpeed,
    coordFactor,
    canPropel
  );
  const farForce = stepOar(
    state.oars.far,
    Boolean(input.w),
    targetOarAngle,
    dt,
    params,
    state.boat.longSpeed,
    coordFactor,
    canPropel
  );
  state.telemetry.totalPropulsion = nearForce + farForce;

  // 4. Hull 2D dynamics (including crab yaw torque & submerged-blade yaw damping)
  const extraYawTorque = (state.oars.near.crabYawTorque || 0) + (state.oars.far.crabYawTorque || 0);
  const nearImmersion = state.oars.near.engaged ? clamp(state.oars.near.depth / params.bladeSubmergedDepth, 0, 1.15) : 0;
  const farImmersion = state.oars.far.engaged ? clamp(state.oars.far.depth / params.bladeSubmergedDepth, 0, 1.15) : 0;
  stepHull(state.boat, nearForce, farForce, extraYawTorque, nearImmersion + farImmersion, dt, params);

  // 5. Roll balance & capsize
  stepBalance(
    state.balance,
    state.oars.near,
    state.oars.far,
    state.rower.seatAccel,
    state.rower.torsoAngle,
    state.rower.torsoVel,
    state.fatigue.level,
    dt,
    params
  );

  if (state.balance.capsized && state.raceState === 'racing') {
    state.raceState = 'capsized';
  }

  // 6. Race timer & finish check
  if (state.raceState === 'racing') {
    if (!state.timerStarted && (input.q || input.w || input.o || input.p)) {
      state.timerStarted = true;
    }
    if (state.timerStarted) {
      state.raceTime += dt;
    }

    // Course boundary penalty stub (enabled in Stage 2)
    if (params.penaltiesEnabled) {
      const absY = Math.abs(state.boat.y);
      if (state.boundaryArmed && absY > params.laneHalfWidth) {
        state.penaltyCount += 1;
        state.boundaryArmed = false;
        state.outsideBoundary = true;
      } else if (!state.boundaryArmed && absY <= params.laneHalfWidth - params.rearmMargin) {
        state.boundaryArmed = true;
        state.outsideBoundary = false;
      }
    }

    state.penalisedTime = state.raceTime + state.penaltyCount * params.boundaryPenaltySec;

    if (state.boat.distance >= params.courseLength) {
      state.raceState = 'finished';
    }
  } else {
    state.penalisedTime = state.raceTime + state.penaltyCount * params.boundaryPenaltySec;
  }
}
