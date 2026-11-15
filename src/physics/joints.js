/**
 * Pure joint integration helpers.
 * All joints are continuous spring-dampers with velocity limits and soft end-stops,
 * guaranteeing |pos_next - pos| <= maxSpeed * dt on every step.
 */

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function stepSpringDamperJoint({
  pos,
  vel,
  min,
  max,
  restPos,
  motorForce,
  springK,
  damping,
  endStopK,
  endStopDamp,
  inertia,
  maxSpeed,
  dt
}) {
  let force = motorForce - springK * (pos - restPos) - damping * vel;

  if (pos < min) {
    force += -endStopK * (pos - min) - endStopDamp * vel;
  } else if (pos > max) {
    force += -endStopK * (pos - max) - endStopDamp * vel;
  }

  const accel = force / inertia;
  const nextVel = clamp(vel + accel * dt, -maxSpeed, maxSpeed);
  const nextPos = pos + nextVel * dt;

  return {
    pos: nextPos,
    vel: nextVel,
    accel
  };
}

export function stepBladeDepth({
  depth,
  depthVel,
  targetDepth,
  timeConstant,
  maxSpeed,
  dt
}) {
  // First-order exponential lag expressed as a velocity-limited step
  const desiredVel = (targetDepth - depth) / Math.max(timeConstant, dt);
  const nextVel = clamp(desiredVel, -maxSpeed, maxSpeed);
  const nextDepth = depth + nextVel * dt;

  return {
    depth: nextDepth,
    depthVel: nextVel
  };
}
