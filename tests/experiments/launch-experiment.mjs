/**
 * Isolated Pass 3.4 & Pass 10 launch-force & added-mass experiment.
 * Does NOT modify production physics. Does NOT increase bladeForceCoeff.
 */

import { PHYSICS_CONFIG } from '../../src/config/physics.js';
import { clamp, stepSpringDamperJoint } from '../../src/physics/joints.js';
import { stepOar } from '../../src/physics/oars.js';
import { stepHull } from '../../src/physics/hull.js';
import { stepBalance } from '../../src/physics/balance.js';
import { stepFatigue } from '../../src/physics/fatigue.js';
import { createInitialState } from '../../src/physics/simulation.js';
import { formatTime, idealRhythmInput } from '../helpers/runner.js';

function runExperiment({ name, addedMassKg = 0, oarForceCapN = Infinity }) {
  const params = {
    ...PHYSICS_CONFIG,
    totalMass: PHYSICS_CONFIG.totalMass + addedMassKg
  };
  const state = createInitialState(params);
  const dt = params.fixedDt;

  let t3 = null;
  let t5 = null;
  let peakSpeed = 0;
  let peakAccel = 0;
  let prevSpeed = 0;
  let v100 = null;
  let v250 = null;
  let v500 = null;
  let recoverySpeedDrop = 0;
  let lastDriveEndSpeed = null;

  for (let i = 0; i < 120 * 140; i++) {
    const t = i * dt;
    const input = idealRhythmInput(t);

    // Mirror simulation.js step, applying optional isolated oarForceCapN
    state.elapsedTime += dt;
    const seatMotorForce = (input.p ? params.seatDriveForce : 0) - (input.o ? params.seatRecoveryForce : 0);
    const seatStep = stepSpringDamperJoint({
      pos: state.rower.seatPos, vel: state.rower.seatVel,
      min: params.seatMin, max: params.seatMax, restPos: 0,
      motorForce: seatMotorForce, springK: params.seatSpringK, damping: params.seatDamping,
      endStopK: params.seatEndStopK, endStopDamp: params.seatEndStopDamp,
      inertia: params.seatMass, maxSpeed: params.maxSeatSpeed, dt
    });
    state.rower.seatPos = seatStep.pos;
    state.rower.seatVel = seatStep.vel;
    state.rower.seatAccel = seatStep.accel;

    const torsoMotorTorque = (input.p ? params.torsoDriveTorque : 0) - (input.o ? params.torsoRecoveryTorque : 0);
    const torsoStep = stepSpringDamperJoint({
      pos: state.rower.torsoAngle, vel: state.rower.torsoVel,
      min: params.torsoMin, max: params.torsoMax, restPos: 0,
      motorForce: torsoMotorTorque, springK: params.torsoSpringK, damping: params.torsoDamping,
      endStopK: params.torsoEndStopK, endStopDamp: params.torsoEndStopDamp,
      inertia: params.torsoInertia, maxSpeed: params.maxTorsoAngularSpeed, dt
    });
    state.rower.torsoAngle = torsoStep.pos;
    state.rower.torsoVel = torsoStep.vel;
    state.rower.torsoAccel = torsoStep.accel;

    const seatDriveNorm = clamp(state.rower.seatVel / params.coordSeatVelRef, 0, 1);
    const torsoDriveNorm = clamp(state.rower.torsoVel / params.coordTorsoVelRef, 0, 1);
    const coordFactor = (params.coordBaseFactor + params.coordMaxBonus * (0.65 * seatDriveNorm + 0.35 * torsoDriveNorm))
      * stepFatigue(state.fatigue, input, dt, params);

    const seatNorm = clamp((state.rower.seatPos - params.seatMin) / (params.seatMax - params.seatMin), 0, 1);
    const torsoNorm = clamp((state.rower.torsoAngle - params.torsoMin) / (params.torsoMax - params.torsoMin), 0, 1);
    const targetOarAngle = params.oarCatchAngle + (0.65 * seatNorm + 0.35 * torsoNorm) * (params.oarFinishAngle - params.oarCatchAngle);

    let nearForce = stepOar(state.oars.near, Boolean(input.q), targetOarAngle, dt, params, state.boat.longSpeed, coordFactor, true);
    let farForce = stepOar(state.oars.far, Boolean(input.w), targetOarAngle, dt, params, state.boat.longSpeed, coordFactor, true);

    if (oarForceCapN < Infinity) {
      nearForce = Math.min(nearForce, oarForceCapN);
      farForce = Math.min(farForce, oarForceCapN);
    }

    const nearImm = state.oars.near.engaged ? clamp(state.oars.near.depth / params.bladeSubmergedDepth, 0, 1.15) : 0;
    const farImm = state.oars.far.engaged ? clamp(state.oars.far.depth / params.bladeSubmergedDepth, 0, 1.15) : 0;
    stepHull(state.boat, nearForce, farForce, 0, nearImm + farImm, dt, params);
    stepBalance(state.balance, state.oars.near, state.oars.far, state.rower.seatAccel, state.rower.torsoAngle, state.rower.torsoVel, state.fatigue.level, dt, params);

    if (!state.timerStarted && (input.q || input.w || input.o || input.p)) state.timerStarted = true;
    if (state.timerStarted) state.raceTime += dt;

    const v = state.boat.speed;
    if (t3 === null && v >= 3.0) t3 = state.raceTime;
    if (t5 === null && v >= 5.0) t5 = state.raceTime;
    if (v > peakSpeed) peakSpeed = v;
    const accel = (v - prevSpeed) / dt;
    if (accel > peakAccel) peakAccel = accel;
    prevSpeed = v;

    if (v100 === null && state.boat.distance >= 100) v100 = v;
    if (v250 === null && state.boat.distance >= 250) v250 = v;
    if (v500 === null && state.boat.distance >= 500) v500 = v;

    // Measure recovery glide speed drop during steady cruising (t ~ 40s)
    if (t > 40 && t < 43) {
      const ph = t % 1.875;
      if (Math.abs(ph - 0.625) < dt) lastDriveEndSpeed = v;
      if (Math.abs(ph - 1.80) < dt && lastDriveEndSpeed !== null) {
        recoverySpeedDrop = lastDriveEndSpeed - v;
      }
    }

    if (state.boat.distance >= 500 || state.balance.capsized) break;
  }

  return {
    name,
    t3: t3 !== null ? `${t3.toFixed(2)}s` : 'never',
    t5: t5 !== null ? `${t5.toFixed(2)}s` : 'never',
    peakSpeed: `${peakSpeed.toFixed(2)} m/s`,
    peakAccel: `${peakAccel.toFixed(2)} m/s²`,
    v100: v100?.toFixed(2) ?? '-',
    v250: v250?.toFixed(2) ?? '-',
    v500: v500?.toFixed(2) ?? '-',
    finish: formatTime(state.raceTime),
    recoveryDrop: `${recoverySpeedDrop.toFixed(2)} m/s`,
    maxRoll: state.balance.peakAbsRoll.toFixed(4),
    maxDrift: state.boat.maxLateralDrift.toFixed(3),
    capsized: state.balance.capsized
  };
}

const results = [
  runExperiment({ name: 'Baseline (100 kg, no cap)' }),
  runExperiment({ name: 'A: Force cap only (420 N/oar)', oarForceCapN: 420 }),
  runExperiment({ name: 'B: Added mass +25 kg (125 kg)', addedMassKg: 25 }),
  runExperiment({ name: 'C: Added mass +35 kg (135 kg)', addedMassKg: 35 }),
  runExperiment({ name: 'D: Cap 420 N/oar + 30 kg', oarForceCapN: 420, addedMassKg: 30 })
];

console.table(results);
