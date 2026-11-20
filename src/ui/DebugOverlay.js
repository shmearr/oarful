/**
 * F2 Debug overlay: live physics telemetry + non-blocking tuning sliders.
 * Gated to Vite dev mode or explicit QA query parameters (?debug=1 / ?qa=1).
 */

export function isDebugModeEnabled({
  search = typeof window !== 'undefined' && window.location ? window.location.search : '',
  isDev = Boolean(typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.DEV)
} = {}) {
  if (isDev) return true;
  if (!search) return false;
  const params = new URLSearchParams(search);
  const debug = params.get('debug');
  const qa = params.get('qa');
  return debug === '1' || debug === 'true' || qa === '1' || qa === 'true';
}

export class DebugOverlay {
  constructor(params, { enabled = isDebugModeEnabled() } = {}) {
    this.params = params;
    this.enabled = Boolean(enabled);
    this.root = document.getElementById('debug-overlay');
    this.telemetryEl = document.getElementById('debug-telemetry');
    this.slidersContainer = document.getElementById('debug-sliders');
    this.hintEl = document.getElementById('hud-debug-hint');
    this.visible = false;

    if (!this.enabled) {
      if (this.root) this.root.classList.add('hidden');
      if (this.hintEl) this.hintEl.classList.add('hidden');
      return;
    }

    if (this.hintEl) this.hintEl.classList.remove('hidden');
    this._buildSliders();
  }

  _buildSliders() {
    const specs = [
      { key: 'oarArmCouplingK', label: 'Arm Coupling K', min: 60, max: 300, step: 5 },
      { key: 'seatDriveForce', label: 'Seat Drive Force', min: 200, max: 700, step: 10 },
      { key: 'bladeForceCoeff', label: 'Blade Force Coeff', min: 20, max: 120, step: 1 },
      { key: 'rollStiffness', label: 'Roll Stiffness', min: 30, max: 200, step: 5 },
      { key: 'capsizeAngle', label: 'Capsize Angle (rad)', min: 0.35, max: 1.0, step: 0.05 }
    ];

    this.slidersContainer.innerHTML = '';
    for (const spec of specs) {
      const row = document.createElement('label');
      row.className = 'debug-slider-row';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = spec.label;

      const valSpan = document.createElement('span');
      valSpan.textContent = String(this.params[spec.key]);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(spec.min);
      input.max = String(spec.max);
      input.step = String(spec.step);
      input.value = String(this.params[spec.key]);
      input.tabIndex = -1; // Never trap keyboard focus

      input.addEventListener('input', () => {
        const v = Number(input.value);
        this.params[spec.key] = v;
        valSpan.textContent = String(v);
      });
      input.addEventListener('change', () => input.blur());
      input.addEventListener('pointerup', () => input.blur());

      row.appendChild(nameSpan);
      row.appendChild(input);
      row.appendChild(valSpan);
      this.slidersContainer.appendChild(row);
    }
  }

  toggle() {
    if (!this.enabled) return;
    this.visible = !this.visible;
    this.root.classList.toggle('hidden', !this.visible);
  }

  update(state) {
    if (!this.enabled || !this.visible) return;
    const b = state.boat;
    const r = state.rower;
    const n = state.oars.near;
    const f = state.oars.far;

    this.telemetryEl.textContent = [
      `State: ${state.raceState} | t=${state.raceTime.toFixed(2)}s`,
      `Boat:  vx=${b.vx.toFixed(2)} vy=${b.vy.toFixed(2)} spd=${b.speed.toFixed(2)} m/s`,
      `Pos:   x=${b.x.toFixed(1)}m y=${b.y.toFixed(2)}m hdg=${b.heading.toFixed(2)}rad yaw=${b.yawRate.toFixed(2)}`,
      `Roll:  ${state.balance.roll.toFixed(3)}rad rate=${state.balance.rollRate.toFixed(3)}`,
      `Rower: seat=${r.seatPos.toFixed(3)}m torso=${r.torsoAngle.toFixed(3)}rad`,
      `Near:  ang=${n.angle.toFixed(2)} depth=${n.depth.toFixed(3)} [${n.phase}] crab=${n.crabSeverity.toFixed(2)}`,
      `Far:   ang=${f.angle.toFixed(2)} depth=${f.depth.toFixed(3)} [${f.phase}] crab=${f.crabSeverity.toFixed(2)}`,
      `Prop:  ${state.telemetry.totalPropulsion.toFixed(1)} N | coord=${state.telemetry.coordFactor.toFixed(2)} | fat=${state.fatigue.level.toFixed(2)}`
    ].join('\n');
  }
}
