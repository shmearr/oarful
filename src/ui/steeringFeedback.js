/**
 * Pure presentation logic for lane/steering status, severity, and contextual hints.
 * Derives corrective oar recommendations directly from the physics sign convention:
 *   yawTorque = (farForce - nearForce) * riggerHalfSpan
 *   - Near oar (Q/A) creates negative yaw -> turns bow toward -y (left in top-down).
 *   - Far oar (W/Z) creates positive yaw -> turns bow toward +y (right in top-down).
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { STEERING_CONFIG } from '../config/steering.js';

export function getHeadingStatus(heading, cfg = STEERING_CONFIG) {
  if (heading < -cfg.veeringHeadingRad) {
    return { code: 'left', label: 'Veering left' };
  }
  if (heading > cfg.veeringHeadingRad) {
    return { code: 'right', label: 'Veering right' };
  }
  return { code: 'straight', label: 'Straight' };
}

export function getDriftSeverity(y, cfg = STEERING_CONFIG) {
  const absY = Math.abs(y);
  if (absY <= cfg.driftGreenMaxM) return 'green';
  if (absY <= cfg.driftAmberMaxM) return 'amber';
  return 'red';
}

export function formatOffCentre(y) {
  const abs = Math.abs(y).toFixed(1);
  if (Math.abs(y) < 0.05) {
    return 'Off-centre: 0.0 m';
  }
  const side = y < 0 ? 'left' : 'right';
  const sign = y < 0 ? '-' : '+';
  return `Off-centre: ${sign}${abs} m (${side})`;
}

/**
 * Computes the corrective oar ('near' or 'far') and contextual hint message
 * from current boat state.
 */
export function evaluateSteeringHint(boat, cfg = STEERING_CONFIG, physicsCfg = PHYSICS_CONFIG) {
  const absY = Math.abs(boat.y);
  const projectedY = boat.y + boat.vy * cfg.projectedPathLookaheadSec;
  const headingLeft = boat.heading < -cfg.veeringHeadingRad;
  const headingRight = boat.heading > cfg.veeringHeadingRad;

  // Priority 1: Imminent buoy-line warning (near boundary or projected to cross ±6m)
  const nearLeftBuoy = boat.y <= -cfg.buoyProximityWarningM || (projectedY <= -physicsCfg.laneHalfWidth && boat.vy < -0.2);
  const nearRightBuoy = boat.y >= cfg.buoyProximityWarningM || (projectedY >= physicsCfg.laneHalfWidth && boat.vy > 0.2);

  if (nearLeftBuoy) {
    // Drifting toward -y (left buoy): need +yaw (turn right) => far oar (W/Z)
    return {
      priority: 2,
      type: 'buoy-left',
      correctiveOar: 'far',
      message: "You're drifting towards the left buoy line — pull harder on the right oar (W/Z)"
    };
  }
  if (nearRightBuoy) {
    // Drifting toward +y (right buoy): need -yaw (turn left) => near oar (Q/A)
    return {
      priority: 2,
      type: 'buoy-right',
      correctiveOar: 'near',
      message: "You're drifting towards the right buoy line — pull harder on the left oar (Q/A)"
    };
  }

  // Priority 2: Ordinary veering hints
  if (headingLeft) {
    // Veering left (heading < 0): need +yaw => far oar (W/Z)
    return {
      priority: 1,
      type: 'veer-left',
      correctiveOar: 'far',
      message: 'Pull harder on the right oar (W/Z)'
    };
  }
  if (headingRight) {
    // Veering right (heading > 0): need -yaw => near oar (Q/A)
    return {
      priority: 1,
      type: 'veer-right',
      correctiveOar: 'near',
      message: 'Pull harder on the left oar (Q/A)'
    };
  }

  return null;
}

/**
 * Stateful hysteresis wrapper to prevent rapid hint flickering around thresholds.
 */
export class SteeringHintController {
  constructor(cfg = STEERING_CONFIG) {
    this.cfg = cfg;
    this.activeHint = null;
    this.holdTimer = 0;
  }

  reset() {
    this.activeHint = null;
    this.holdTimer = 0;
  }

  update(state, dt) {
    if (state.raceState !== 'racing') {
      this.reset();
      return null;
    }

    const candidate = evaluateSteeringHint(state.boat, this.cfg);
    this.holdTimer = Math.max(0, this.holdTimer - dt);

    if (candidate) {
      // Imminent buoy warning immediately supersedes lower-priority veering hint
      if (!this.activeHint || candidate.priority > this.activeHint.priority) {
        this.activeHint = candidate;
        this.holdTimer = this.cfg.hintMinHoldSec;
        return this.activeHint;
      }
      if (this.holdTimer <= 0 && candidate.type !== this.activeHint.type) {
        this.activeHint = candidate;
        this.holdTimer = this.cfg.hintMinHoldSec;
      }
      return this.activeHint;
    }

    // No new candidate: check hysteresis lower bounds before clearing active hint
    if (this.activeHint) {
      const withinClearHeading = Math.abs(state.boat.heading) <= this.cfg.hintClearHeadingRad;
      const withinClearDrift = Math.abs(state.boat.y) <= this.cfg.hintClearDriftM;
      if (this.holdTimer <= 0 && withinClearHeading && withinClearDrift) {
        this.activeHint = null;
      }
    }

    return this.activeHint;
  }
}
