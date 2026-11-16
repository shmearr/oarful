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
      this.steeringHintEl.classList.add('hidden');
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

    // Contextual steering hint (single message, hysteresis-filtered, hidden when straight & safe)
    const hint = this.hintController.update(state, dt);
    if (this.steeringHintEl) {
      if (hint) {
        this.steeringHintEl.textContent = hint.message;
        this.steeringHintEl.className = hint.priority >= 2 ? 'hint-urgent' : 'hint-warn';
      } else {
        this.steeringHintEl.className = 'hidden';
      }
    }

    // Signed roll bar (-capsizeAngle to +capsizeAngle mapped to 0%..100%)
    const norm = Math.max(-1, Math.min(1, state.balance.roll / PHYSICS_CONFIG.capsizeAngle));
    const pct = 50 + norm * 48;
    this.balanceNeedleEl.style.left = `${pct}%`;
    this.balanceNeedleEl.classList.toggle('danger', Math.abs(norm) > 0.65);
    this.balanceValueEl.textContent = `${(state.balance.roll * (180 / Math.PI)).toFixed(1)}°`;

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
