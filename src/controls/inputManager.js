/**
 * Native window keyboard input manager with character-based matching,
 * French AZERTY equivalent support (A/Z for Q/W), non-Latin code fallback,
 * and blur/visibilitychange safety.
 */

import { CONTROL_BINDINGS, SYSTEM_BINDINGS, createEmptyInput } from '../config/controls.js';

const LATIN_LETTER_RE = /^[a-z]$/;

export class InputManager {
  constructor({ onRestart = null, onToggleDebug = null, onStart = null, onEscape = null } = {}) {
    this.held = createEmptyInput();
    this.onRestart = onRestart;
    this.onToggleDebug = onToggleDebug;
    this.onStart = onStart;
    this.onEscape = onEscape;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this._clearAll.bind(this);
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _matchBinding(event, binding) {
    const key = event.key ? event.key.toLowerCase() : '';
    if (binding.keys.includes(key)) {
      return true;
    }
    // Fall back to physical event.code when event.key is not a Latin letter (e.g. Cyrillic)
    if (!LATIN_LETTER_RE.test(key) && binding.codes.includes(event.code)) {
      return true;
    }
    return false;
  }

  _resolveAction(event) {
    if (this._matchBinding(event, CONTROL_BINDINGS.nearOar)) return 'q';
    if (this._matchBinding(event, CONTROL_BINDINGS.farOar)) return 'w';
    if (this._matchBinding(event, CONTROL_BINDINGS.recovery)) return 'o';
    if (this._matchBinding(event, CONTROL_BINDINGS.legDrive)) return 'p';
    return null;
  }

  _isTextInputFocused() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'TEXTAREA' || (tag === 'INPUT' && el.type !== 'range' && el.type !== 'button');
  }

  _handleKeyDown(event) {
    if (event.repeat) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this._isTextInputFocused()) return;

    if (this._matchBinding(event, SYSTEM_BINDINGS.debugToggle)) {
      event.preventDefault();
      if (this.onToggleDebug) this.onToggleDebug();
      return;
    }

    if (this._matchBinding(event, SYSTEM_BINDINGS.restart)) {
      event.preventDefault();
      if (this.onRestart) this.onRestart();
      return;
    }

    if (event.code === 'Escape') {
      if (this.onEscape && this.onEscape()) {
        event.preventDefault();
        return;
      }
    }

    if (event.code === 'Space' || event.code === 'Enter') {
      if (this.onStart && this.onStart()) {
        event.preventDefault();
        return;
      }
    }

    const action = this._resolveAction(event);
    if (action) {
      event.preventDefault();
      this.held[action] = true;
    }
  }

  _handleKeyUp(event) {
    const action = this._resolveAction(event);
    if (action) {
      this.held[action] = false;
    }
  }

  _handleVisibilityChange() {
    if (document.hidden) {
      this._clearAll();
    }
  }

  _clearAll() {
    this.held.q = false;
    this.held.w = false;
    this.held.o = false;
    this.held.p = false;
  }

  getSnapshot() {
    return {
      q: this.held.q,
      w: this.held.w,
      o: this.held.o,
      p: this.held.p
    };
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }
}
