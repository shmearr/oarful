/**
 * Fatigue model: gradually reduces propulsion and roll restoring stiffness
 * over a ~100s race, primarily when the player mashes or over-strokes.
 * A well-paced, coordinated row remains viable throughout.
 */

import { clamp } from './joints.js';

export function createFatigueState() {
  return {
    level: 0, // 0 = fresh, 1 = exhausted
    effectiveness: 1.0,
    prevInput: { q: false, w: false, o: false, p: false },
    toggleRate: 0
  };
}

export function stepFatigue(fatigue, input, dt, params) {
  if (!params.fatigueEnabled) {
    fatigue.level = 0;
    fatigue.effectiveness = 1.0;
    return 1.0;
  }

  // Count key transitions to detect rapid mashing / over-stroking
  let toggles = 0;
  if (input.q !== fatigue.prevInput.q) toggles += 1;
  if (input.w !== fatigue.prevInput.w) toggles += 1;
  if (input.o !== fatigue.prevInput.o) toggles += 1;
  if (input.p !== fatigue.prevInput.p) toggles += 1;

  fatigue.prevInput.q = Boolean(input.q);
  fatigue.prevInput.w = Boolean(input.w);
  fatigue.prevInput.o = Boolean(input.o);
  fatigue.prevInput.p = Boolean(input.p);

  // Exponentially smoothed toggle frequency (toggles per second)
  const instantRate = toggles / dt;
  fatigue.toggleRate += (instantRate - fatigue.toggleRate) * Math.min(1, dt * 1.8);

  const activeWork = (input.q || input.w || input.p || input.o) ? 1 : 0;
  const fightingInputs = (input.o && input.p) ? 1 : 0;
  // Normal 32 spm is ~4.2 toggles/s; mashing exceeds ~7 toggles/s
  const excessMash = Math.max(0, (fatigue.toggleRate - 5.5) / 6.0);

  const gain =
    activeWork * params.fatigueAccumRate * 0.35 +
    (excessMash + fightingInputs * 0.8) * params.fatigueMashPenalty;

  const recovery = activeWork === 0 ? params.fatigueRecoverRate : params.fatigueRecoverRate * 0.45;

  fatigue.level = clamp(fatigue.level + (gain - recovery) * dt, 0, 1);
  fatigue.effectiveness = 1 - (1 - params.fatigueMinEffectiveness) * fatigue.level;

  return fatigue.effectiveness;
}
