/**
 * Visual, steering-feedback, and lane-inset display thresholds.
 * Presentation-only: never imported or used by physics calculations.
 */

export const STEERING_CONFIG = {
  // Heading status thresholds (radians)
  straightHeadingRad: 0.035, // ~2.0 deg: within ±this is "Straight"
  veeringHeadingRad: 0.035,  // Beyond this is "Veering left" (< 0) or "Veering right" (> 0)

  // Lateral drift severity thresholds (metres from centreline)
  driftGreenMaxM: 3.0, // <= 3.0m: green (comfortably within course)
  driftAmberMaxM: 5.0, // 3.0m..5.0m: amber (approaching buoy line)
  // > 5.0m: red (dangerously close to or beyond ±6.0m buoy line)

  // Contextual hint thresholds
  buoyProximityWarningM: 4.5, // Trigger imminent buoy warning at |y| >= 4.5m
  hintMinHoldSec: 0.9,        // Persistence window to prevent rapid message flickering
  hintClearHeadingRad: 0.02,  // Hysteresis lower bound to clear veering hint
  hintClearDriftM: 4.0,       // Hysteresis lower bound to clear buoy proximity hint

  // Projected-path line in the lane/heading inset
  projectedPathLookaheadSec: 2.5,
  projectedPathMinLengthM: 3.0,
  projectedPathScalePxPerM: 6.5,

  // Visual-only angle exaggeration factor for the inset boat & projected path
  visualAngleExaggeration: 3.0,

  // Explanatory line shown with control hints
  steeringExplainer:
    'Steer by balancing your left and right oar strokes. Watch the projected path to stay between the buoys.'
};
