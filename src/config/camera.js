/**
 * Camera, perspective projection, and visual-only rendering configuration
 * for the angled top-down 3/4 overhead view.
 * Never imported or used by physics calculations.
 */

export const CAMERA_CONFIG = {
  // Overhead pitch angle from horizontal (60–70 deg recommended)
  pitchDeg: 65,

  // World-to-screen scale
  pixelsPerMetre: 34,

  // Slight horizontal Z-offset so elevated parts (head, lifted blades) read with 3/4 depth
  zOffsetXRatio: 0.14,

  // Smooth follow camera parameters
  followStiffness: 6.5,
  lookAheadSec: 0.45,
  forwardLeadM: 2.4, // Keeps more course visible ahead of the boat
  lateralFollowRatio: 0.72,

  // Water & wake visuals
  waterGridSpacingM: 4.5,
  buoySpacingM: 12.5,
  wakeSampleIntervalSec: 0.04,
  wakeMaxPoints: 45
};
