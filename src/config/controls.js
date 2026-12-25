/**
 * Control bindings for Oarful.
 * Uses character-based matching (event.key) as primary, supporting both
 * QWERTY (Q/W/O/P) and French AZERTY equivalent oar keys (A/Z/O/P),
 * with physical event.code fallback for non-Latin keyboard layouts.
 */

export const CONTROL_BINDINGS = {
  nearOar: {
    keys: ['q', 'a'],
    codes: ['KeyQ'],
    label: 'Q / A',
    description: 'Near oar (drive / catch)'
  },
  farOar: {
    keys: ['w', 'z'],
    codes: ['KeyW'],
    label: 'W / Z',
    description: 'Far oar (drive / catch)'
  },
  recovery: {
    keys: ['o'],
    codes: ['KeyO'],
    label: 'O',
    description: 'Recovery (seat stern, fold torso)'
  },
  legDrive: {
    keys: ['p'],
    codes: ['KeyP'],
    label: 'P',
    description: 'Leg drive (seat bow, open torso)'
  }
};

export const SYSTEM_BINDINGS = {
  restart: {
    keys: ['r'],
    codes: ['KeyR'],
    label: 'R'
  },
  debugToggle: {
    keys: ['f2'],
    codes: ['F2'],
    label: 'F2'
  }
};

export function createEmptyInput() {
  return {
    q: false,
    w: false,
    o: false,
    p: false
  };
}
