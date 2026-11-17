/**
 * Stage 1 minimal HUD overlay: distance, time, speed, signed balance bar,
 * control hints, and capsize/finish status banner.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { STEERING_CONFIG } from '../config/steering.js';
import { SteeringHintController } from './steeringFeedback.js';

function formatRaceTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  return `${mins}:${secs.toFixed(2).padStart(5, '0')}`;
}

export class HudOverlay {
  constructor() {
    this.distanceEl = document.getElementById('hud-distance');
    this.timeEl = document.getElementById('hud-time');
    this.penaltyEl = document.getElementById('hud-penalty');
    this.speedEl = document.getElementById('hud-speed');
    this.balanceNeedleEl = document.getElementById('balance-needle');
    this.balanceValueEl = document.getElementById('balance-value');
    this.crabAlertEl = document.getElementById('crab-alert');
    this.steeringHintEl = document.getElementById('steering-hint');
    this.steeringExplainerEl = document.getElementById('steering-explainer');
    this.statusBannerEl = document.getElementById('status-banner');
    this.statusTitleEl = document.getElementById('status-title');
    this.statusSubEl = document.getElementById('status-sub');

    this.hintController = new SteeringHintController(STEERING_CONFIG);
    if (this.steeringExplainerEl) {
      this.steeringExplainerEl.textContent = STEERING_CONFIG.steeringExplainer;
    }
  }

  reset() {
    this.hintController.reset();
    if (this.steeringHintEl) {
      this.steeringHintEl.textContent = '';
      this.steeringHintEl.className = 'hidden';
    }
  }

  update(state, dt = 1 / 60) {
    const dist = Math.max(0, Math.min(PHYSICS_CONFIG.courseLength, state.boat.distance));
    this.distanceEl.textContent = `${dist.toFixed(1)} / ${PHYSICS_CONFIG.courseLength} m`;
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

    if (state.raceState === 'capsized') {
      this.statusBannerEl.classList.remove('hidden');
      this.statusTitleEl.textContent = 'CAPSIZED!';
      this.statusSubEl.textContent = `At ${dist.toFixed(1)} m — Press R to restart`;
    } else if (state.raceState === 'finished') {
      this.statusBannerEl.classList.remove('hidden');
      const penText = state.penaltyCount > 0 ? ` (Penalised: ${formatRaceTime(state.penalisedTime)})` : '';
      this.statusTitleEl.textContent = `FINISHED — ${formatRaceTime(state.raceTime)}${penText}`;
      this.statusSubEl.textContent = 'Press R to race again';
    } else {
      this.statusBannerEl.classList.add('hidden');
    }
  }
}
