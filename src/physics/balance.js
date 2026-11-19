/**
 * Signed roll balance model, outrigger blade support, and physics-driven capsize.
 */

import { clamp } from './joints.js';

export function createBalanceState() {
  return {
    roll: 0,
    rollRate: 0,
    peakAbsRoll: 0,
    capsized: false,
    capsizeDir: 0
  };
}

export function stepBalance(balance, nearOar, farOar, seatAccel, torsoAngle, torsoVel, fatigueLevel, dt, params) {
  if (balance.capsized) {
    // Physics-driven capsize tumble past 90 degrees into the water
    const targetCapsizeRoll = balance.capsizeDir * (Math.PI * 0.58);
    const capsizeTorque = (targetCapsizeRoll - balance.roll) * params.capsizeGravityTorque - 26.0 * balance.rollRate;
    const rollAccel = capsizeTorque / params.rollInertia;
    balance.rollRate += rollAccel * dt;
    balance.roll += balance.rollRate * dt;
    balance.peakAbsRoll = Math.max(balance.peakAbsRoll, Math.abs(balance.roll));
    return;
  }

  const nearImmersion = nearOar.engaged ? clamp(nearOar.depth / params.bladeSubmergedDepth, 0, 1.1) : 0;
  const farImmersion = farOar.engaged ? clamp(farOar.depth / params.bladeSubmergedDepth, 0, 1.1) : 0;
  const nearStable = nearImmersion * (1 - clamp(nearOar.crabSeverity || 0, 0, 1));
  const farStable = farImmersion * (1 - clamp(farOar.crabSeverity || 0, 0, 1));
  const totalImmersion = nearStable + farStable;

  // Hydrostatic restoring torque weakens with fatigue and high heel angles
  const fatigueScale = 1 - params.fatigueRollPenalty * clamp(fatigueLevel, 0, 1);
  const heelSoftening = 1 - clamp((Math.abs(balance.roll) - 0.22) / Math.max(0.1, params.capsizeAngle - 0.22), 0, 0.45);
  const restoringTorque = -params.rollStiffness * fatigueScale * heelSoftening * balance.roll - params.rollDamping * balance.rollRate;

  // Outrigger stabilization from submerged (non-crabbing) blades
  let outriggerTorque = -params.outriggerDamping * totalImmersion * balance.rollRate;
  if (balance.roll > 0 && nearStable > 0) {
    outriggerTorque -= params.outriggerStiffness * nearStable * balance.roll;
  } else if (balance.roll < 0 && farStable > 0) {
    outriggerTorque += params.outriggerStiffness * farStable * -balance.roll;
  }

  // Supporting buoyancy torque when a blade rests on its side
  outriggerTorque += (farImmersion - nearImmersion) * params.outriggerSupportTorque * 0.25;

  // Disturbances from asymmetric oar drive, torso lean/swing, seat acceleration, and crabs
  const oarAsymTorque = (nearOar.propulsionForce - farOar.propulsionForce) * params.oarAsymmetryRollFactor * 0.1;
  const rollSign = balance.roll >= 0 ? 1 : -1;
  // Extreme torso lean or rapid torso swing destabilizes an un-outriggered hull when already tilted
  const unstabilized = 1 - clamp(totalImmersion * 0.75, 0, 0.92);
  const tiltFactor = clamp((Math.abs(balance.roll) - 0.10) / 0.18, 0, 1.4);
  const torsoInstability = (Math.abs(torsoAngle) * 1.8 + Math.abs(torsoVel) * 0.55) * params.torsoRollFactor * tiltFactor * unstabilized * rollSign;
  const torsoAsym = torsoAngle * (nearImmersion - farImmersion) * params.torsoRollFactor * 0.25;
  const seatDisturbance = seatAccel * 0.02 * params.seatAccelRollFactor * (Math.abs(balance.roll) > 0.005 ? rollSign : 0);
  const crabTorque = (nearOar.crabRollTorque || 0) + (farOar.crabRollTorque || 0);

  const totalTorque = restoringTorque + outriggerTorque + oarAsymTorque + torsoInstability + torsoAsym + seatDisturbance + crabTorque;
  const rollAccel = totalTorque / params.rollInertia;

  balance.rollRate += rollAccel * dt;
  balance.roll += balance.rollRate * dt;
  balance.peakAbsRoll = Math.max(balance.peakAbsRoll, Math.abs(balance.roll));

  if (Math.abs(balance.roll) >= params.capsizeAngle) {
    balance.capsized = true;
    balance.capsizeDir = balance.roll >= 0 ? 1 : -1;
  }
}
