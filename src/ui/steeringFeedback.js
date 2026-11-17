/**
 * Pure presentation logic for lane/steering status, severity, Sideways! state,
 * and hysteresis-filtered contextual hints.
 *
 * Corrective oar recommendations are derived directly from physics:
 *   yawTorque = (farForce - nearForce) * riggerHalfSpan
 *   - Near oar (Q) creates negative yaw -> turns bow toward -y (top buoy line ↑).
 *   - Far oar (W) creates positive yaw -> turns bow toward +y (bottom buoy line ↓).
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { STEERING_CONFIG } from '../config/steering.js';

export function normalizeAngle(rad) {
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

export function getHeadingStatus(heading, cfg = STEERING_CONFIG) {
  const h = normalizeAngle(heading);
  if (Math.abs(h) >= cfg.sidewaysHeadingRad) {
    return { code: 'sideways', label: 'Sideways!' };
  }
  if (h < -cfg.veeringHeadingRad) {
    return { code: 'top', label: 'Veering top ↑' };
  }
  if (h > cfg.veeringHeadingRad) {
    return { code: 'bottom', label: 'Veering bottom ↓' };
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
  const dir = y < 0 ? 'top ↑' : 'bottom ↓';
  const sign = y < 0 ? '-' : '+';
  return `Off-centre: ${sign}${abs} m (${dir})`;
}

/**
 * Evaluates raw candidate hint from boat physics state using entry thresholds.
 */
export function evaluateSteeringHint(boat, cfg = STEERING_CONFIG, physicsCfg = PHYSICS_CONFIG) {
  const h = normalizeAngle(boat.heading);
  const projectedY = boat.y + boat.vy * cfg.projectedPathLookaheadSec;

  // Priority 3: Sideways! (|heading| >= 45 deg) — suppresses ordinary hints
  if (Math.abs(h) >= cfg.sidewaysHeadingRad) {
    // h < 0 (pointing toward top/-y): need +yaw => far oar (W)
    // h > 0 (pointing toward bottom/+y): need -yaw => near oar (Q)
    const correctiveOar = h < 0 ? 'far' : 'near';
    const key = correctiveOar === 'far' ? 'W' : 'Q';
    return {
      priority: 3,
      type: `sideways-${correctiveOar}`,
      direction: correctiveOar,
      correctiveOar,
      message: `Sideways! Row one oar to turn back — pull ${key}`
    };
  }

  // Priority 2: Drift toward top (-y) or bottom (+y) buoy line
  const nearTopBuoy =
    boat.y <= -cfg.hintDriftEnterM ||
    (projectedY <= -physicsCfg.laneHalfWidth && boat.vy < -0.25);
  const nearBottomBuoy =
    boat.y >= cfg.hintDriftEnterM ||
    (projectedY >= physicsCfg.laneHalfWidth && boat.vy > 0.25);

  if (nearTopBuoy) {
    // Drifting toward -y (top buoy): need +yaw => far oar (W)
    return {
      priority: 2,
      type: 'buoy-top',
      direction: 'far',
      correctiveOar: 'far',
      message: 'Drifting towards the top buoy line ↑ — pull W harder'
    };
  }
  if (nearBottomBuoy) {
    // Drifting toward +y (bottom buoy): need -yaw => near oar (Q)
    return {
      priority: 2,
      type: 'buoy-bottom',
      direction: 'near',
      correctiveOar: 'near',
      message: 'Drifting towards the bottom buoy line ↓ — pull Q harder'
    };
  }

  // Priority 1: Ordinary veering beyond minimum heading-error threshold
  if (h < -cfg.hintHeadingEnterRad) {
    return {
      priority: 1,
      type: 'veer-top',
      direction: 'far',
      correctiveOar: 'far',
      message: 'Pull W harder'
    };
  }
  if (h > cfg.hintHeadingEnterRad) {
    return {
      priority: 1,
      type: 'veer-bottom',
      direction: 'near',
      correctiveOar: 'near',
      message: 'Pull Q harder'
    };
  }

  return null;
}

/**
 * Stateful persistence + hysteresis controller:
 * - Requires condition to persist `hintPersistInSec` before showing.
 * - Uses separate exit thresholds (`hintHeadingExitRad`, `hintDriftExitM`, `sidewaysExitRad`).
 * - Prevents switching directly between opposite directions within `hintMinHoldSec` (~1s).
 */
export class SteeringHintController {
  constructor(cfg = STEERING_CONFIG) {
    this.cfg = cfg;
    this.activeHint = null;
    this.holdTimer = 0;
    this.pendingType = null;
    this.pendingTimer = 0;
    this.hadError = false;
    this.onCourseTimer = 0;
  }

  reset() {
    this.activeHint = null;
    this.holdTimer = 0;
    this.pendingType = null;
    this.pendingTimer = 0;
    this.hadError = false;
    this.onCourseTimer = 0;
  }

  _stillValidForActive(boat) {
    const h = normalizeAngle(boat.heading);
    if (!this.activeHint) return false;
    if (this.activeHint.priority === 3) {
      return Math.abs(h) > this.cfg.sidewaysExitRad;
    }
    if (this.activeHint.priority === 2) {
      return Math.abs(boat.y) > this.cfg.hintDriftExitM;
    }
    return Math.abs(h) > this.cfg.hintHeadingExitRad;
  }

  update(state, dt) {
    if (state.raceState !== 'racing') {
      this.reset();
      return null;
    }

    const boat = state.boat;
    const candidate = evaluateSteeringHint(boat, this.cfg);
    this.holdTimer = Math.max(0, this.holdTimer - dt);
    this.onCourseTimer = Math.max(0, this.onCourseTimer - dt);

    if (candidate) {
      // Sideways! (priority 3) appears immediately if already active or persisted
      if (!this.activeHint) {
        if (this.pendingType === candidate.type) {
          this.pendingTimer += dt;
        } else {
          this.pendingType = candidate.type;
          this.pendingTimer = dt;
        }
        if (this.pendingTimer >= this.cfg.hintPersistInSec || candidate.priority === 3) {
          this.activeHint = candidate;
          this.holdTimer = this.cfg.hintMinHoldSec;
          this.pendingType = null;
          this.pendingTimer = 0;
          this.hadError = true;
          this.onCourseTimer = 0;
        }
        return this.activeHint;
      }

      // Higher-priority state (e.g. Sideways! or buoy warning) supersedes lower priority
      if (candidate.priority > this.activeHint.priority) {
        this.activeHint = candidate;
        this.holdTimer = this.cfg.hintMinHoldSec;
        this.hadError = true;
        this.onCourseTimer = 0;
        return this.activeHint;
      }

      // Prevent switching directly between opposite directions within hintMinHoldSec (~1s)
      if (candidate.direction !== this.activeHint.direction && this.holdTimer > 0) {
        return this.activeHint;
      }

      if (candidate.type !== this.activeHint.type && this.holdTimer <= 0) {
        this.activeHint = candidate;
        this.holdTimer = this.cfg.hintMinHoldSec;
        this.hadError = true;
        this.onCourseTimer = 0;
      }
      return this.activeHint;
    }

    // No candidate above entry threshold: reset pending timer
    this.pendingType = null;
    this.pendingTimer = 0;

    // Clear active hint only after holdTimer expires AND boat recovers inside exit threshold
    if (this.activeHint && this.holdTimer <= 0 && !this._stillValidForActive(boat)) {
      this.activeHint = null;
      if (this.hadError) {
        this.onCourseTimer = this.cfg.onCourseShowSec ?? 1.8;
        this.hadError = false;
      }
    }

    return this.activeHint;
  }
}
