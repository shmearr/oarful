/**
 * Oar kinematics, blade-water relative velocity, propulsion, emergent phase,
 * and Stage 2 crab triggers / recovery.
 */

import { clamp, stepBladeDepth, stepSpringDamperJoint } from './joints.js';

export function createOarState(side, params) {
  return {
    side, // 'near' (+y starboard) | 'far' (-y port)
    angle: params.oarCatchAngle * 0.5,
    angularVelocity: 0,
    depth: params.bladeAirDepth,
    depthVelocity: 0,
    bladeVelocity: 0, // Tangential tip speed in boat frame (m/s)
    bladeWaterVelocity: 0, // Relative to water along boat longitudinal axis (m/s)
    engaged: false,
    wasEngaged: false,
    propulsionForce: 0,
    phase: 'recovery',
    crabSeverity: 0,
    crabTimer: 0,
    crabCooldown: 0,
    crabCount: 0,
    crabYawTorque: 0,
    crabRollTorque: 0
  };
}

export function deriveOarPhase(oar, params) {
  if (oar.crabSeverity > 0.15) {
    return 'crab';
  }
  if (!oar.engaged) {
    return 'recovery';
  }
  if (oar.depthVelocity < -0.25 && oar.angle > params.oarFinishAngle - 0.35) {
    return 'release';
  }
  if (oar.angularVelocity > 0.25) {
    return 'drive';
  }
  if (oar.angle < params.oarCatchAngle + 0.35) {
    return 'catch';
  }
  return 'drive';
}

export function stepOar(oar, isHeld, targetOarAngle, dt, params, boatLongVel, coordFactor, canPropel) {
  oar.wasEngaged = oar.engaged;

  // Oar sweep is driven by the rower's slide & torso (P/O) via arm coupling.
  // Holding Q/W drops the blade into the water; releasing Q/W lifts it out.
  // During a severe crab, water resistance briefly fights the oar sweep.
  const crabJamFactor = 1 - clamp(oar.crabSeverity * 0.55, 0, 0.55);
  const motorTorque = params.oarArmCouplingK * (targetOarAngle - oar.angle) * crabJamFactor;

  const depthRatio = oar.depth > 0
    ? clamp(oar.depth / params.bladeSubmergedDepth, 0, 1.25)
    : 0;
  const effectiveDamping = params.oarDamping + depthRatio * 6.5 + oar.crabSeverity * 12.0;

  const joint = stepSpringDamperJoint({
    pos: oar.angle,
    vel: oar.angularVelocity,
    min: params.oarCatchAngle,
    max: params.oarFinishAngle,
    restPos: params.oarCatchAngle,
    motorForce: motorTorque,
    springK: 0,
    damping: effectiveDamping,
    endStopK: params.oarEndStopK,
    endStopDamp: params.oarEndStopDamp,
    inertia: params.oarInertia,
    maxSpeed: params.maxOarAngularSpeed,
    dt
  });

  oar.angle = joint.pos;
  oar.angularVelocity = joint.vel;

  const targetDepth = isHeld ? params.bladeSubmergedDepth : params.bladeAirDepth;
  const depthStep = stepBladeDepth({
    depth: oar.depth,
    depthVel: oar.depthVelocity,
    targetDepth,
    timeConstant: params.bladeDepthTimeConstant,
    maxSpeed: params.maxBladeDepthSpeed,
    dt
  });

  oar.depth = depthStep.depth;
  oar.depthVelocity = depthStep.depthVel;
  oar.engaged = oar.depth > params.bladeLiftMinDepth;

  // Blade longitudinal velocity in boat frame (sweeping +angularVelocity moves blade astern)
  const cosA = Math.cos(oar.angle);
  const bladeAftSpeed = params.oarOutboard * oar.angularVelocity * Math.max(0.25, cosA);
  oar.bladeVelocity = bladeAftSpeed;

  // Velocity of blade relative to water along boat's +x axis:
  // Negative => blade pushes water astern (forward thrust).
  // Positive => water pushes blade toward bow (drag / crab).
  const vBladeWater = boatLongVel - bladeAftSpeed;
  oar.bladeWaterVelocity = vBladeWater;

  const immersion = oar.engaged ? clamp(oar.depth / params.bladeSubmergedDepth, 0, 1.15) : 0;

  // Crab trigger detection (Stage 2)
  if (oar.crabCooldown > 0) {
    oar.crabCooldown = Math.max(0, oar.crabCooldown - dt);
  }

  if (params.crabEnabled && canPropel && oar.engaged && oar.crabCooldown <= 0) {
    const justEntered = !oar.wasEngaged && oar.engaged;
    const earlyCatch = justEntered && oar.angularVelocity < params.crabRecoveryAngularVelThreshold && boatLongVel > 1.2;
    const lateRelease = oar.angle > params.oarFinishAngle - 0.14 && vBladeWater > params.crabWaterVelThreshold;
    const wrongSweep = vBladeWater > params.crabWaterVelThreshold * 1.15 && oar.angularVelocity < -0.45;

    if (earlyCatch || lateRelease || wrongSweep) {
      const speedFactor = clamp((Math.max(vBladeWater, Math.abs(oar.angularVelocity)) + Math.abs(boatLongVel) * 0.25) / 4.2, 0.3, 1.0);
      const newSeverity = clamp(speedFactor * Math.max(0.45, immersion), 0.35, 1.0);
      if (newSeverity > oar.crabSeverity) {
        oar.crabSeverity = newSeverity;
        oar.crabTimer = 0.55;
        oar.crabCooldown = params.crabCooldown;
        oar.crabCount += 1;
      }
    }
  }

  // Decay crab severity (faster when blade is lifted out of the water, allowing recovery)
  if (oar.crabTimer > 0) {
    oar.crabTimer = Math.max(0, oar.crabTimer - dt);
  }
  if (oar.crabSeverity > 0) {
    const decayRate = oar.engaged ? params.crabDecaySubmerged : params.crabDecayAir;
    oar.crabSeverity = Math.max(0, oar.crabSeverity - decayRate * dt);
  }

  let propulsionForce = 0;
  let crabYaw = 0;
  let crabRoll = 0;

  if (canPropel && oar.engaged) {
    if (vBladeWater < 0 && oar.crabSeverity < 0.25) {
      const pushSpeed = -vBladeWater;
      propulsionForce = params.bladeForceCoeff * immersion * coordFactor * pushSpeed * Math.min(pushSpeed, 5.0);
    } else if (vBladeWater >= 0) {
      propulsionForce = -params.bladeReverseDragCoeff * immersion * vBladeWater * (1 + vBladeWater * 0.35);
    }
  }

  if (canPropel && oar.crabSeverity > 0.05) {
    const sideSign = oar.side === 'near' ? 1 : -1;
    const activeImmersion = Math.max(0.25, immersion);
    propulsionForce -= params.crabBrakeCoeff * oar.crabSeverity * activeImmersion;
    // Near (+y) crab drags starboard side back -> yaws bow toward +y (positive)
    crabYaw = sideSign * params.crabYawTorque * oar.crabSeverity * activeImmersion;
    crabRoll = sideSign * params.crabRollTorque * oar.crabSeverity * activeImmersion;
  }

  oar.crabYawTorque = crabYaw;
  oar.crabRollTorque = crabRoll;
  oar.propulsionForce = propulsionForce;
  oar.phase = deriveOarPhase(oar, params);

  return propulsionForce;
}
