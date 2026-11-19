/**
 * Tunable physics, boat, oar, rower, and course parameters.
 * All units are SI: metres (m), seconds (s), radians (rad), kilograms (kg), Newtons (N).
 */

export const PHYSICS_CONFIG = {
  // Simulation timing
  fixedDt: 1 / 120,
  maxFrameDt: 0.05,
  maxStepsPerFrame: 6,

  // Boat & total system mass
  totalMass: 100.0, // ~14 kg scull + ~86 kg rower
  boatLength: 8.2,
  bowOffset: 4.1, // Distance from boat centre to bow tip
  sternOffset: 4.1,
  yawInertia: 520.0, // kg·m²
  riggerHalfSpan: 0.80, // Lateral distance from centreline to oarlock/blade centre

  // Hydrodynamic hull drag
  // Anchor: ~90 N longitudinal drag at 5.0 m/s => 3.6 * 25 = 90 N
  longDragQuad: 3.6,
  longDragLin: 1.5,
  latDragQuad: 55.0,
  latDragLin: 18.0,
  yawDragQuad: 110.0,
  yawDragLin: 38.0,
  bladeYawDamping: 260.0, // Extra rotational yaw damping per submerged blade

  // Oar geometry & angular joint
  oarInboard: 0.88,
  oarOutboard: 2.00,
  oarCatchAngle: -0.95, // Swept toward bow (rad)
  oarFinishAngle: 0.65, // Swept toward stern (rad)
  oarInertia: 2.2,
  oarArmCouplingK: 165.0, // Spring coupling from rower slide/torso (P/O) to oar angle
  oarDamping: 7.5,
  oarEndStopK: 500.0,
  oarEndStopDamp: 32.0,
  maxOarAngularSpeed: 6.5, // rad/s

  // Blade depth (vertical lag model: depth > 0 is submerged)
  bladeSubmergedDepth: 0.16, // m
  bladeAirDepth: -0.14, // m
  bladeDepthTimeConstant: 0.045, // s (~45 ms physical lag)
  maxBladeDepthSpeed: 8.0, // m/s

  // Blade propulsion & water interaction
  bladeForceCoeff: 47.5,
  bladeReverseDragCoeff: 28.0,
  bladeLiftMinDepth: 0.005,

  // Crab mechanics
  crabEnabled: true,
  crabWaterVelThreshold: 1.65, // m/s relative forward water flow on submerged blade
  crabRecoveryAngularVelThreshold: -1.1, // rad/s moving toward bow when entering water
  crabBrakeCoeff: 95.0, // Sudden hydrodynamic braking force per unit severity
  crabYawTorque: 210.0, // Strong yaw torque throwing boat off course
  crabRollTorque: 48.0, // Balance disturbance torque
  crabDecaySubmerged: 1.1, // /s decay while blade stays in water
  crabDecayAir: 3.2, // /s faster recovery when blade is lifted out
  crabCooldown: 0.35, // s before same oar can re-trigger a fresh crab spike

  // Fatigue model
  fatigueEnabled: true,
  fatigueAccumRate: 0.011, // Gradual accumulation under sustained/rapid mashing
  fatigueMashPenalty: 0.028, // Extra fatigue when toggling rapidly or fighting O+P
  fatigueRecoverRate: 0.012, // Recovery during clean/relaxed phases
  fatigueMinEffectiveness: 0.58, // Never makes game arbitrarily unwinnable
  fatigueRollPenalty: 0.35, // Restoring roll stiffness weakens up to 35% at full fatigue

  // Seat sliding joint (P = bow/+x, O = stern/-x)

  // Seat sliding joint (P = bow/+x, O = stern/-x)
  seatMin: -0.35,
  seatMax: 0.35,
  seatMass: 18.0,
  seatDriveForce: 420.0,
  seatRecoveryForce: 320.0,
  seatSpringK: 10.0,
  seatDamping: 88.0,
  seatEndStopK: 3500.0,
  seatEndStopDamp: 160.0,
  maxSeatSpeed: 2.2, // m/s

  // Torso angular joint (P = open toward bow/+, O = fold toward stern/-)
  torsoMin: -0.55,
  torsoMax: 0.50,
  torsoInertia: 10.0,
  torsoDriveTorque: 120.0,
  torsoRecoveryTorque: 95.0,
  torsoSpringK: 8.0,
  torsoDamping: 22.0,
  torsoEndStopK: 900.0,
  torsoEndStopDamp: 50.0,
  maxTorsoAngularSpeed: 4.5, // rad/s

  // Leg/torso + oar coordination multiplier
  coordBaseFactor: 0.62,
  coordMaxBonus: 0.65,
  coordSeatVelRef: 0.95,
  coordTorsoVelRef: 1.4,

  // Balance (signed roll, rad)
  rollInertia: 28.0,
  rollStiffness: 52.0,
  rollDamping: 13.0,
  outriggerStiffness: 160.0,
  outriggerDamping: 44.0,
  outriggerSupportTorque: 18.0, // Supporting torque on blade's own side when submerged
  oarAsymmetryRollFactor: 0.21,
  torsoRollFactor: 16.0,
  seatAccelRollFactor: 0.40,
  capsizeAngle: 0.52, // ~30 deg
  capsizeGravityTorque: 130.0,

  // Course & boundaries
  courseLength: 500.0,
  laneHalfWidth: 6.0,
  rearmMargin: 1.0,
  boundaryPenaltySec: 3.0,
  boundaryDragGain: 2.2,

  // Stage 2 feature flags
  penaltiesEnabled: true
};
