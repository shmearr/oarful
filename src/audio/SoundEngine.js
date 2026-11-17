/**
 * Dual-oar Web Audio API sound engine for Oarful.
 * Defaults to muted; loads ./audio/oar-enter.ogg (blade entry) and
 * ./audio/oar-drive.mp3 (water pull) with per-oar stereo panning and
 * pitch micro-variation so both oars blend naturally without phasing.
 */

const AUDIO_ENABLED = true;
const MUTE_STORAGE_KEY = 'oarful_muted_v1';
const ENTER_URL = './audio/oar-enter.mp3';
const DRIVE_URL = './audio/oar-drive.mp3';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enterBuffer = null;
    this.driveBuffer = null;
    this.loading = false;
    this.muted = this._loadMuted();

    // Per-oar drive playback handles so lifting a blade fades out its drive cleanly
    this.activeDrive = {
      near: null,
      far: null
    };
    this.lastDriveAt = {
      near: 0,
      far: 0
    };
  }

  _loadMuted() {
    if (!AUDIO_ENABLED) return true;
    try {
      if (typeof window === 'undefined') return true;
      return window.localStorage.getItem(MUTE_STORAGE_KEY) !== '0';
    } catch {
      return true;
    }
  }

  _saveMuted() {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(MUTE_STORAGE_KEY, this.muted ? '1' : '0');
      }
    } catch {
      // Ignore storage errors
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this._saveMuted();
    if (this.muted) {
      this.stopDrive('near');
      this.stopDrive('far');
    } else {
      this._ensureContext();
    }
    return this.muted;
  }

  _ensureContext() {
    if (!AUDIO_ENABLED || this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this._loadClips();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _loadClips() {
    if (this.loading || !this.ctx || typeof fetch !== 'function') return;
    this.loading = true;

    const loadOne = (url) =>
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .catch(() => null);

    Promise.all([loadOne(ENTER_URL), loadOne(DRIVE_URL)])
      .then(([enterBuf, driveBuf]) => {
        if (enterBuf) this.enterBuffer = enterBuf;
        if (driveBuf) this.driveBuffer = driveBuf;
      })
      .finally(() => {
        this.loading = false;
      });
  }

  unlock() {
    this._ensureContext();
  }

  _connectPanned(source, gainNode, panValue) {
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(panValue, this.ctx.currentTime);
      source.connect(gainNode);
      gainNode.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      source.connect(gainNode);
      gainNode.connect(this.ctx.destination);
    }
  }

  /**
   * Plays oar-enter.ogg when a blade enters the water.
   * Near oar pans slightly left (-0.32), far oar pans slightly right (+0.32),
   * with slight pitch offset to avoid comb-filtering when both enter together.
   */
  playCatch(side = 'near') {
    const ctx = this._ensureContext();
    if (!ctx || !this.enterBuffer) return;

    const now = ctx.currentTime;
    const pan = side === 'near' ? -0.32 : 0.32;
    const baseRate = side === 'near' ? 0.97 : 1.03;
    const rate = baseRate + (Math.random() - 0.5) * 0.04;

    const dur = Math.min(1.6, this.enterBuffer.duration);
    const src = ctx.createBufferSource();
    src.buffer = this.enterBuffer;
    src.playbackRate.setValueAtTime(rate, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(0.75, now + 0.025);
    amp.gain.setTargetAtTime(0, now + Math.max(0.05, dur - 0.25), 0.06);

    this._connectPanned(src, amp, pan);
    src.start(now, 0);
    src.stop(now + dur + 0.05);
  }

  /**
   * Starts smooth oar-drive.mp3 playback for a submerged sweeping oar.
   * Does not restart if already playing for that oar.
   */
  startDrive(side = 'near', intensity = 1) {
    if (this.activeDrive[side]) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.driveBuffer) return;

    const now = ctx.currentTime;
    // Prevent rapid re-triggering if angularVelocity hovers near threshold
    if (now - this.lastDriveAt[side] < 0.35) return;
    this.lastDriveAt[side] = now;

    const pan = side === 'near' ? -0.35 : 0.35;
    const baseRate = side === 'near' ? 0.98 : 1.02;
    const rate = baseRate + (Math.random() - 0.5) * 0.03;
    const targetGain = Math.min(0.55, 0.28 + intensity * 0.22);

    const dur = this.driveBuffer.duration;
    const src = ctx.createBufferSource();
    src.buffer = this.driveBuffer;
    src.playbackRate.setValueAtTime(rate, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, now);
    amp.gain.linearRampToValueAtTime(targetGain, now + 0.07);

    this._connectPanned(src, amp, pan);
    src.start(now, 0, dur);

    const handle = { src, amp, stopping: false };
    this.activeDrive[side] = handle;
    src.onended = () => {
      if (this.activeDrive[side] === handle) {
        this.activeDrive[side] = null;
      }
    };
  }

  /**
   * Smoothly fades out the oar's drive sound when the blade lifts or stops sweeping.
   */
  stopDrive(side = 'near') {
    const handle = this.activeDrive[side];
    if (!handle || handle.stopping || !this.ctx) return;
    handle.stopping = true;

    const now = this.ctx.currentTime;
    try {
      handle.amp.gain.cancelScheduledValues(now);
      handle.amp.gain.setTargetAtTime(0, now, 0.045);
      handle.src.stop(now + 0.35);
    } catch {
      // Ignore if already stopped
    }
    this.activeDrive[side] = null;
  }

  playCrab(side = 'near') {
    const ctx = this._ensureContext();
    if (!ctx || !this.enterBuffer) return;

    this.stopDrive(side);
    const now = ctx.currentTime;
    const pan = side === 'near' ? -0.45 : 0.45;
    const dur = Math.min(0.65, this.enterBuffer.duration);

    const src = ctx.createBufferSource();
    src.buffer = this.enterBuffer;
    src.playbackRate.setValueAtTime(0.72, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.85, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    this._connectPanned(src, amp, pan);
    src.start(now, 0, dur + 0.02);
  }

  playCapsize() {
    this.stopDrive('near');
    this.stopDrive('far');
    const ctx = this._ensureContext();
    if (!ctx || !this.enterBuffer) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.enterBuffer;
    src.playbackRate.setValueAtTime(0.58, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.9, now + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    src.connect(amp);
    amp.connect(ctx.destination);
    src.start(now);
  }

  _playTone({ freqStart, freqEnd, duration = 0.12, type = 'sine', gain = 0.12, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== undefined && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCountdownTick(isGo = false) {
    if (isGo) {
      this._playTone({ freqStart: 880, freqEnd: 880, duration: 0.2, type: 'triangle', gain: 0.12 });
    } else {
      this._playTone({ freqStart: 520, freqEnd: 520, duration: 0.08, type: 'sine', gain: 0.08 });
    }
  }

  playFinish() {
    this.stopDrive('near');
    this.stopDrive('far');
    this._playTone({ freqStart: 523.25, freqEnd: 523.25, duration: 0.16, type: 'triangle', gain: 0.12, delay: 0 });
    this._playTone({ freqStart: 659.25, freqEnd: 659.25, duration: 0.16, type: 'triangle', gain: 0.12, delay: 0.11 });
    this._playTone({ freqStart: 783.99, freqEnd: 783.99, duration: 0.32, type: 'triangle', gain: 0.16, delay: 0.22 });
  }
}
