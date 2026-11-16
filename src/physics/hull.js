/**
 * 2D boat hull dynamics: longitudinal/lateral drag, yaw, drift, and course distance.
 */

export function createBoatState(overrides = {}) {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    longSpeed: 0,
    latSpeed: 0,
    heading: 0,
    yawRate: 0,
    distance: 0,
    maxLateralDrift: 0,
    ...overrides
  };
}

export function stepHull(boat, nearForce, farForce, extraYawTorque, totalBladeImmersion, dt, params) {
  const cosH = Math.cos(boat.heading);
  const sinH = Math.sin(boat.heading);
  // Forward unit vector: (cosH, sinH); Starboard (+y) unit vector: (-sinH, cosH)
  const vLong = boat.vx * cosH + boat.vy * sinH;
  const vLat = boat.vx * -sinH + boat.vy * cosH;

  // Boundary drag increases smoothly near/outside the ±laneHalfWidth buoys
  const absY = Math.abs(boat.y);
  const boundaryRatio = Math.max(0, (absY - (params.laneHalfWidth - 1.5)) / 1.5);
  const boundaryMult = 1 + params.boundaryDragGain * Math.min(boundaryRatio, 2.0);

  const totalThrust = nearForce + farForce;
  const longDrag = -(params.longDragQuad * vLong * Math.abs(vLong) + params.longDragLin * vLong);
  const latDrag = -(params.latDragQuad * vLat * Math.abs(vLat) + params.latDragLin * vLat) * boundaryMult;

  const netLong = totalThrust + longDrag;
  const netLat = latDrag;

  const fx = netLong * cosH + netLat * -sinH;
  const fy = netLong * sinH + netLat * cosH;

  const ax = fx / params.totalMass;
  const ay = fy / params.totalMass;

  boat.vx += ax * dt;
  boat.vy += ay * dt;
  boat.x += boat.vx * dt;
  boat.y += boat.vy * dt;

  // Yaw torque: far (+starboard turn) minus near (-port turn) + crab yaw torque
  const yawTorque = (farForce - nearForce) * params.riggerHalfSpan + extraYawTorque;
  const submergedYawDamp = params.bladeYawDamping * totalBladeImmersion * boat.yawRate;
  const yawDrag = -(params.yawDragQuad * boat.yawRate * Math.abs(boat.yawRate) + params.yawDragLin * boat.yawRate) - submergedYawDamp;
  const yawAccel = (yawTorque + yawDrag) / params.yawInertia;

  boat.yawRate += yawAccel * dt;
  boat.heading += boat.yawRate * dt;

  // Recompute speeds & course progress
  const nextCosH = Math.cos(boat.heading);
  const nextSinH = Math.sin(boat.heading);
  boat.longSpeed = boat.vx * nextCosH + boat.vy * nextSinH;
  boat.latSpeed = boat.vx * -nextSinH + boat.vy * nextCosH;
  boat.speed = Math.hypot(boat.vx, boat.vy);

  // Bow position along the course axis (+x)
  boat.distance = boat.x + params.bowOffset * nextCosH;
  if (Math.abs(boat.y) > boat.maxLateralDrift) {
    boat.maxLateralDrift = Math.abs(boat.y);
  }
}
