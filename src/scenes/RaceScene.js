/**
 * Main Phaser 3 scene: fixed-timestep physics loop (120 Hz), state interpolation,
 * input snapshot wiring, renderers, HUD, inset map, and F2 debug overlay.
 */

import Phaser from 'phaser';
import { PHYSICS_CONFIG } from '../config/physics.js';
import { CAMERA_CONFIG } from '../config/camera.js';
import { createEmptyInput } from '../config/controls.js';
import { cloneState, createInitialState, stepSimulation } from '../physics/simulation.js';
import { InputManager } from '../controls/inputManager.js';
import { CameraProjection } from '../rendering/CameraProjection.js';
import { WaterRenderer } from '../rendering/WaterRenderer.js';
import { BoatRenderer } from '../rendering/BoatRenderer.js';
import { RowerRenderer } from '../rendering/RowerRenderer.js';
import { HudOverlay } from '../ui/HudOverlay.js';
import { InsetMap } from '../ui/InsetMap.js';
import { DebugOverlay } from '../ui/DebugOverlay.js';
import { Screens } from '../ui/Screens.js';
import { loadPersonalBest, savePersonalBest } from '../ui/storage.js';
import { SoundEngine } from '../audio/SoundEngine.js';
import { trackEvent, trackPersonalBest, trackRaceCapsize } from '../analytics.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function interpolateState(prev, curr, alpha) {
  return {
    ...curr,
    boat: {
      ...curr.boat,
      x: lerp(prev.boat.x, curr.boat.x, alpha),
      y: lerp(prev.boat.y, curr.boat.y, alpha),
      heading: lerp(prev.boat.heading, curr.boat.heading, alpha)
    },
    rower: {
      ...curr.rower,
      seatPos: lerp(prev.rower.seatPos, curr.rower.seatPos, alpha),
      torsoAngle: lerp(prev.rower.torsoAngle, curr.rower.torsoAngle, alpha)
    },
    oars: {
      near: {
        ...curr.oars.near,
        angle: lerp(prev.oars.near.angle, curr.oars.near.angle, alpha),
        depth: lerp(prev.oars.near.depth, curr.oars.near.depth, alpha)
      },
      far: {
        ...curr.oars.far,
        angle: lerp(prev.oars.far.angle, curr.oars.far.angle, alpha),
        depth: lerp(prev.oars.far.depth, curr.oars.far.depth, alpha)
      }
    },
    balance: {
      ...curr.balance,
      roll: lerp(prev.balance.roll, curr.balance.roll, alpha)
    }
  };
}

export class RaceScene extends Phaser.Scene {
  constructor() {
    super('RaceScene');
  }

  create() {
    this.params = { ...PHYSICS_CONFIG, courseLength: 200 };
    this.countdownDuration = 2.4;
    this.capsizeDelayDuration = 1.35;
    this.phase = 'start'; // 'start' | 'countdown' | 'racing' | 'capsize_delay' | 'results'
    this.pausedFromPhase = null;
    this.countdownTimer = 0;
    this.goBannerTimer = 0;
    this.capsizeDelayTimer = 0;

    this.state = createInitialState(this.params, { raceState: 'countdown' });
    this.prevState = cloneState(this.state);
    this.accumulator = 0;

    const width = this.scale.width;
    const height = this.scale.height;

    this.projection = new CameraProjection(width, height, CAMERA_CONFIG);
    this.projection.reset(this.state.boat);

    this.waterRenderer = new WaterRenderer(this, this.projection);
    this.waterRenderer.setCourseLength(this.params.courseLength);
    this.boatRenderer = new BoatRenderer(this, this.projection);
    this.rowerRenderer = new RowerRenderer(this, this.projection);

    this.hud = new HudOverlay();
    this.insetMap = new InsetMap(document.getElementById('inset-canvas'));
    this.debugOverlay = new DebugOverlay(this.params);
    this.soundEngine = new SoundEngine();
    this.lastCountdownBeat = 0;
    this.driveSwishTimer = 0;
    this.prevAudioNearEngaged = false;
    this.prevAudioFarEngaged = false;
    this.prevAudioNearCrab = false;
    this.prevAudioFarCrab = false;
    this.hasStartedOnce = false;
    this.lastOutcome = null;
    this.gameStartedTracked = false;
    this.raceReadyAtMs = null;

    this.muteBtn = document.getElementById('mute-btn');
    this.startMuteBtn = document.getElementById('start-mute-btn');
    this._syncMuteBtn();

    const handleMuteClick = (btn) => {
      btn.blur();
      this.soundEngine.toggleMute();
      this._syncMuteBtn();
    };
    if (this.muteBtn) {
      this.muteBtn.addEventListener('click', () => handleMuteClick(this.muteBtn));
    }
    if (this.startMuteBtn) {
      this.startMuteBtn.addEventListener('click', () => handleMuteClick(this.startMuteBtn));
    }
    const handleRestart = () => {
      if ((this.phase === 'results' || this.phase === 'capsize_delay') && this.lastOutcome) {
        trackEvent('game_replay', {
          distance_mode: `${this.params.courseLength}m`,
          previous_outcome: this.lastOutcome
        });
      }
      this.startRace(this.params.courseLength);
    };

    this.screens = new Screens({
      onStart: (dist) => this.startRace(dist),
      onRestart: handleRestart,
      onOpenHelp: () => this.openHelp(),
      onCloseHelp: () => this.closeHelp(),
      onSelectDistance: (dist) => {
        if (this.phase === 'start' && !this.pausedFromPhase) {
          this.params.courseLength = dist;
          this.waterRenderer.setCourseLength(dist);
          this.hud.refreshPb(dist);
        }
      }
    });
    this.screens.showStart({ canResume: false });

    this.inputManager = new InputManager({
      onRestart: () => {
        if (this.phase !== 'start') {
          handleRestart();
        }
      },
      onStart: () => {
        if (this.screens.isGuideOpen()) {
          this.screens.closeGuide();
          return true;
        }
        if (this.phase === 'start') {
          this.startRace(this.screens.selectedDistance);
          return true;
        }
        return false;
      },
      onEscape: () => {
        if (this.screens.isGuideOpen()) {
          this.screens.closeGuide();
          return true;
        }
        return false;
      },
      onToggleDebug: () => this.debugOverlay.toggle()
    });

    this.events.once('shutdown', () => this.inputManager.destroy());
    this.events.once('destroy', () => this.inputManager.destroy());
  }

  _syncMuteBtn() {
    const muted = this.soundEngine.muted;
    const svgOn = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
    const svgOff = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;

    for (const btn of [this.muteBtn, this.startMuteBtn]) {
      if (!btn) continue;
      btn.innerHTML = muted ? svgOff : svgOn;
      btn.classList.toggle('muted', muted);
      btn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
      btn.title = muted ? 'Sound Off (click to unmute)' : 'Sound On (click to mute)';
    }
  }

  openHelp() {
    if (this.phase === 'start') return;
    const canResume = this.phase === 'racing' || this.phase === 'countdown';
    this.pausedFromPhase = canResume ? this.phase : null;
    this.phase = 'start';
    this.screens.setDistance(this.params.courseLength);
    this.screens.showStart({ canResume });
  }

  closeHelp() {
    if (this.pausedFromPhase) {
      this.phase = this.pausedFromPhase;
      this.pausedFromPhase = null;
      this.screens.hideStart();
    }
  }

  startRace(courseLength = this.screens.selectedDistance) {
    if ((this.phase === 'racing' || this.pausedFromPhase === 'racing') && this.state && this.state.raceTime < 10.0) {
      trackEvent('early_reset', {
        distance_mode: `${this.params.courseLength}m`,
        race_time_sec: Number(this.state.raceTime.toFixed(2)),
        distance_m: Number(this.state.boat.x.toFixed(2))
      });
    }
    this.soundEngine.unlock();
    this.params.courseLength = courseLength;
    this.waterRenderer.setCourseLength(courseLength);
    this.state = createInitialState(this.params, { raceState: 'countdown' });
    this.prevState = cloneState(this.state);
    this.accumulator = 0;
    this.phase = 'countdown';
    this.pausedFromPhase = null;
    this.countdownTimer = this.countdownDuration;
    this.lastCountdownBeat = 3;
    this.soundEngine.playCountdownTick(false);
    this.goBannerTimer = 0;
    this.capsizeDelayTimer = 0;
    this.prevAudioNearEngaged = false;
    this.prevAudioFarEngaged = false;
    this.prevAudioNearCrab = false;
    this.prevAudioFarCrab = false;
    this.lastOutcome = null;
    this.gameStartedTracked = false;
    this.raceReadyAtMs = null;
    this.projection.reset(this.state.boat);
    this.waterRenderer.reset();
    this.hud.reset(courseLength);
    this.screens.showCountdown(3);
  }

  update(_time, deltaMs) {
    const frameDt = Math.min(deltaMs / 1000, this.params.maxFrameDt);
    this.accumulator += frameDt;

    // Gate input during start screen; allow joint setup during countdown
    const liveInput = this.phase === 'start' ? createEmptyInput() : this.inputManager.getSnapshot();

    if (this.phase === 'countdown') {
      this.countdownTimer -= frameDt;
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        this.state.raceState = 'racing';
        this.raceReadyAtMs = performance.now();
        this.goBannerTimer = 0.75;
        this.screens.showGo(true);
        this.soundEngine.playCountdownTick(true);
      } else {
        const beat = (this.countdownTimer / this.countdownDuration) * 3;
        const ceilBeat = Math.ceil(beat);
        if (ceilBeat !== this.lastCountdownBeat && ceilBeat >= 1) {
          this.lastCountdownBeat = ceilBeat;
          this.soundEngine.playCountdownTick(false);
        }
        this.screens.showCountdown(beat);
      }
    } else if (this.phase === 'racing') {
      if (this.state.timerStarted) {
        if (this.goBannerTimer > 0) {
          this.goBannerTimer -= frameDt;
          this.screens.showGo(false);
        } else {
          this.screens.hideCountdown();
        }
      } else {
        this.screens.showGo(true);
      }
    } else if (this.phase === 'capsize_delay') {
      this.capsizeDelayTimer -= frameDt;
      if (this.capsizeDelayTimer <= 0) {
        this.phase = 'results';
        this.screens.showCapsize(this.state, this.params.courseLength);
      }
    }

    const fixedDt = this.params.fixedDt;
    let steps = 0;

    if (this.phase !== 'start') {
      while (this.accumulator >= fixedDt && steps < this.params.maxStepsPerFrame) {
        this.prevState = cloneState(this.state);
        stepSimulation(this.state, liveInput, fixedDt, this.params);
        this.accumulator -= fixedDt;
        steps += 1;
      }
    } else {
      this.accumulator = 0;
    }

    if (steps >= this.params.maxStepsPerFrame) {
      this.accumulator = 0;
    }

    // Detect race start (first player oar input) and race end transitions after stepping simulation
    if (this.phase === 'racing') {
      if (this.state.timerStarted && !this.gameStartedTracked) {
        this.gameStartedTracked = true;
        const timeToFirstStrokeMs = this.raceReadyAtMs !== null
          ? Math.max(0, Math.round(performance.now() - this.raceReadyAtMs))
          : 0;
        trackEvent('game_start', {
          distance_mode: `${this.params.courseLength}m`,
          time_to_first_stroke_ms: timeToFirstStrokeMs,
          is_replay: this.hasStartedOnce
        });
        this.hasStartedOnce = true;
      }

      if (this.state.raceState === 'capsized') {
        this.phase = 'capsize_delay';
        this.lastOutcome = 'capsized';
        this.capsizeDelayTimer = this.capsizeDelayDuration;
        trackRaceCapsize({
          distanceMode: `${this.params.courseLength}m`,
          distanceM: Math.max(0, this.state.boat.distance),
          raceTimeSec: this.state.raceTime,
          capsizeSide: this.state.balance.roll >= 0 ? 'near' : 'far'
        });
        this.screens.hideCountdown();
        this.soundEngine.playCapsize();
      } else if (this.state.raceState === 'finished') {
        this.phase = 'results';
        this.lastOutcome = 'completed';
        trackEvent('race_complete', {
          distance_mode: `${this.params.courseLength}m`,
          finish_time_sec: Number(this.state.penalisedTime.toFixed(2))
        });
        this.screens.hideCountdown();
        this.soundEngine.playFinish();
        const prevPb = loadPersonalBest(this.params.courseLength);
        const pbResult = savePersonalBest(this.state.penalisedTime, this.state.raceTime, this.params.courseLength);
        if (pbResult.isNewBest) {
          const improvementSec = prevPb
            ? Math.max(0, prevPb.penalisedTime - this.state.penalisedTime)
            : 0;
          trackPersonalBest({
            distanceMode: `${this.params.courseLength}m`,
            finishTimeSec: this.state.penalisedTime,
            improvementSec
          });
        }
        this.hud.refreshPb(this.params.courseLength);
        this.screens.showFinish(this.state, this.params.courseLength, pbResult);
      }
    }

    // Audio triggers for independent near & far oars (enter + continuous drive + crab)
    if (this.phase === 'racing' || this.phase === 'countdown') {
      const n = this.state.oars.near;
      const f = this.state.oars.far;

      if (n.engaged && !this.prevAudioNearEngaged && liveInput.q) this.soundEngine.playCatch('near');
      if (f.engaged && !this.prevAudioFarEngaged && liveInput.w) this.soundEngine.playCatch('far');

      if (n.engaged && n.angularVelocity > 0.7 && n.crabSeverity <= 0.25) {
        this.soundEngine.startDrive('near', Math.min(1, n.angularVelocity / 3.5));
      } else {
        this.soundEngine.stopDrive('near');
      }

      if (f.engaged && f.angularVelocity > 0.7 && f.crabSeverity <= 0.25) {
        this.soundEngine.startDrive('far', Math.min(1, f.angularVelocity / 3.5));
      } else {
        this.soundEngine.stopDrive('far');
      }

      const nCrab = n.crabSeverity > 0.25;
      const fCrab = f.crabSeverity > 0.25;
      if (nCrab && !this.prevAudioNearCrab) this.soundEngine.playCrab('near');
      if (fCrab && !this.prevAudioFarCrab) this.soundEngine.playCrab('far');

      this.prevAudioNearEngaged = n.engaged;
      this.prevAudioFarEngaged = f.engaged;
      this.prevAudioNearCrab = nCrab;
      this.prevAudioFarCrab = fCrab;
    } else {
      this.soundEngine.stopDrive('near');
      this.soundEngine.stopDrive('far');
    }

    const alpha = this.accumulator / fixedDt;
    const renderState = interpolateState(this.prevState, this.state, alpha);

    this.projection.update(renderState.boat, frameDt);
    this.waterRenderer.update(renderState, frameDt);
    const handles = this.boatRenderer.update(renderState);
    this.rowerRenderer.update(renderState, handles);

    this.hud.update(this.state, frameDt, this.params.courseLength);
    this.insetMap.update(this.state);
    this.debugOverlay.update(this.state);
  }
}
