/**
 * Stage 1 minimal HUD overlay: distance, time, speed, signed balance bar,
 * control hints, and capsize/finish status banner.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { STEERING_CONFIG } from '../config/steering.js';
import { SteeringHintController } from './steeringFeedback.js';
import { loadPersonalBest } from './storage.js';

function formatRaceTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

export class HudOverlay {
  constructor() {
    this.distanceEl = document.getElementById('hud-distance');
    this.progressFillEl = document.getElementById('hud-progress-fill');
    this.timeEl = document.getElementById('hud-time');
    this.pbEl = document.getElementById('hud-pb');
    this.penaltyEl = document.getElementById('hud-penalty');
    this.speedEl = document.getElementById('hud-speed');
    this.balanceNeedleEl = document.getElementById('balance-needle');
    this.balanceValueEl = document.getElementById('balance-value');
    this.crabAlertEl = document.getElementById('crab-alert');
    this.steeringHintEl = document.getElementById('steering-hint');
    this.steeringExplainerEl = document.getElementById('steering-explainer');

    this.hintController = new SteeringHintController(STEERING_CONFIG);
    if (this.steeringExplainerEl) {
      this.steeringExplainerEl.textContent = STEERING_CONFIG.steeringExplainer;
    }
    this.refreshPb(200);
  }

  refreshPb(courseLength = 200) {
    if (!this.pbEl) return;
    const pb = loadPersonalBest(courseLength);
    if (pb) {
      this.pbEl.textContent = `PB (${courseLength}m) ${formatRaceTime(pb.penalisedTime)}`;
      this.pbEl.classList.remove('hidden');
    } else {
      this.pbEl.classList.add('hidden');
    }
  }

  reset(courseLength = 200) {
    this.hintController.reset();
    this.refreshPb(courseLength);
    if (this.steeringHintEl) {
      this.steeringHintEl.textContent = '';
      this.steeringHintEl.className = 'hidden';
    }
  }

  update(state, dt = 1 / 60, courseLength = PHYSICS_CONFIG.courseLength) {
    const dist = Math.max(0, Math.min(courseLength, state.boat.distance));
    this.distanceEl.textContent = `${dist.toFixed(1)} / ${courseLength} m`;
    if (this.progressFillEl) {
      this.progressFillEl.style.width = `${(dist / courseLength) * 100}%`;
    }
    this.timeEl.textContent = formatRaceTime(state.raceTime);

    if (state.penaltyCount > 0) {
      this.penaltyEl.classList.remove('hidden');
      this.penaltyEl.textContent = `+${state.penaltyCount * PHYSICS_CONFIG.boundaryPenaltySec}s (${formatRaceTime(state.penalisedTime)})`;
    } else {
      this.penaltyEl.classList.add('hidden');
    }

    this.speedEl.textContent = `${state.boat.speed.toFixed(2)} m/s`;

    const isCrab = state.oars.near.crabSeverity > 0.25 || state.oars.far.crabSeverity > 0.25;
    this.crabAlertEl.classList.toggle('hidden', !isCrab || state.raceState !== 'racing');

    // Contextual steering hint (hidden at start; shows "On course" briefly only after correcting an error)
    const hint = this.hintController.update(state, dt);
    if (this.steeringHintEl) {
      if (state.raceState !== 'racing') {
        this.steeringHintEl.className = 'hidden';
      } else if (hint) {
        this.steeringHintEl.textContent = hint.message;
        if (hint.priority >= 3) {
          this.steeringHintEl.className = 'hint-sideways';
        } else if (hint.priority >= 2) {
          this.steeringHintEl.className = 'hint-urgent';
        } else {
          this.steeringHintEl.className = 'hint-warn';
        }
      } else if (this.hintController.onCourseTimer > 0) {
        this.steeringHintEl.textContent = 'On course';
        this.steeringHintEl.className = 'hint-neutral';
      } else {
        this.steeringHintEl.className = 'hidden';
      }
    }

    // Signed roll bar mapped strictly to [-capsizeAngle, +capsizeAngle] at 0%..100%
    const ratio = state.balance.roll / PHYSICS_CONFIG.capsizeAngle;
    const clampedRatio = Math.max(-1, Math.min(1, ratio));
    const pct = 50 + clampedRatio * 50;
    const absRatio = Math.abs(ratio);

    this.balanceNeedleEl.style.left = `${pct}%`;
    this.balanceNeedleEl.classList.toggle(
      'amber',
      absRatio >= STEERING_CONFIG.balanceAmberRatio && absRatio < STEERING_CONFIG.balanceDangerRatio
    );
    this.balanceNeedleEl.classList.toggle('danger', absRatio >= STEERING_CONFIG.balanceDangerRatio);

    const deg = state.balance.roll * (180 / Math.PI);
    const dirTag = Math.abs(deg) < 1.5 ? '' : deg < 0 ? ' (Far ↑)' : ' (Near ↓)';
    this.balanceValueEl.textContent = `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°${dirTag}`;
    this.balanceValueEl.className =
      absRatio >= STEERING_CONFIG.balanceDangerRatio
        ? 'balance-val-danger'
        : absRatio >= STEERING_CONFIG.balanceAmberRatio
          ? 'balance-val-amber'
          : '';
  }
}
