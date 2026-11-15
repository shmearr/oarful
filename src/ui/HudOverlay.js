/**
 * Stage 1 minimal HUD overlay: distance, time, speed, signed balance bar,
 * control hints, and capsize/finish status banner.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';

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
    this.statusBannerEl = document.getElementById('status-banner');
    this.statusTitleEl = document.getElementById('status-title');
    this.statusSubEl = document.getElementById('status-sub');
  }

  update(state) {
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
