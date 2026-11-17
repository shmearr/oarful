/**
 * Visual, steering-feedback, balance-bar, and lane-inset display thresholds.
 * Presentation-only: never imported or used by physics calculations.
 */

export const STEERING_CONFIG = {
  // Heading status thresholds (radians)
  straightHeadingRad: 0.05,     // ~2.9 deg: within ±this is "Straight"
  veeringHeadingRad: 0.05,      // Beyond this in inset status is "Veering top/bottom"
  sidewaysHeadingRad: Math.PI / 4, // 45 deg: triggers "Sideways!" state
  sidewaysExitRad: 0.62,        // ~35.5 deg: hysteresis exit threshold for "Sideways!"

  // Lateral drift severity thresholds (metres from centreline)
  driftGreenMaxM: 3.0,          // <= 3.0m: green (comfortably within course)
  driftAmberMaxM: 5.0,          // 3.0m..5.0m: amber (approaching buoy line)

  // Contextual steering hint hysteresis & persistence
  hintHeadingEnterRad: 0.085,   // ~4.9 deg: minimum heading error to trigger hint
  hintHeadingExitRad: 0.04,     // ~2.3 deg: must recover inside this to clear hint
  hintDriftEnterM: 3.8,         // m: minimum lateral drift to trigger buoy hint
  hintDriftExitM: 2.8,          // m: must recover inside this to clear buoy hint
  hintPersistInSec: 0.35,       // Condition must persist 0.35s before showing hint
  hintMinHoldSec: 1.0,          // Prevents switching directly between directions within 1.0s
  onCourseShowSec: 1.8,         // Show "On course" briefly only after correcting an error

  // Balance bar warning thresholds (fraction of PHYSICS_CONFIG.capsizeAngle)
  balanceAmberRatio: 0.50,
  balanceDangerRatio: 0.75,

  // Projected-path line in the lane/heading inset
  projectedPathLookaheadSec: 2.5,
  projectedPathMinLengthM: 3.0,
  projectedPathScalePxPerM: 6.5,

  // Visual-only angle exaggeration factor for the inset boat & projected path
  visualAngleExaggeration: 3.0,

  // Explanatory line shown with control hints
  steeringExplainer:
    'Steer by balancing Q and W strokes. Watch the projected path to stay between the buoys.'
};
