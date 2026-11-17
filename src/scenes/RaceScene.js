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
import { savePersonalBest } from '../ui/storage.js';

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
    this.screens = new Screens({
      onStart: (dist) => this.startRace(dist),
      onRestart: () => this.startRace(this.params.courseLength),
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
          this.startRace(this.params.courseLength);
        }
      },
      onStart: () => {
        if (this.phase === 'start') {
          this.startRace(this.screens.selectedDistance);
          return true;
        }
        return false;
      },
      onToggleDebug: () => this.debugOverlay.toggle()
    });

    this.events.once('shutdown', () => this.inputManager.destroy());
    this.events.once('destroy', () => this.inputManager.destroy());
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
    this.params.courseLength = courseLength;
    this.waterRenderer.setCourseLength(courseLength);
    this.state = createInitialState(this.params, { raceState: 'countdown' });
    this.prevState = cloneState(this.state);
    this.accumulator = 0;
    this.phase = 'countdown';
    this.pausedFromPhase = null;
    this.countdownTimer = this.countdownDuration;
    this.goBannerTimer = 0;
    this.capsizeDelayTimer = 0;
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
        this.goBannerTimer = 0.75;
        this.screens.showGo(true);
      } else {
        const beat = (this.countdownTimer / this.countdownDuration) * 3;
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

    // Detect race end transitions after stepping simulation
    if (this.phase === 'racing') {
      if (this.state.raceState === 'capsized') {
        this.phase = 'capsize_delay';
        this.capsizeDelayTimer = this.capsizeDelayDuration;
        this.screens.hideCountdown();
      } else if (this.state.raceState === 'finished') {
        this.phase = 'results';
        this.screens.hideCountdown();
        const pbResult = savePersonalBest(this.state.penalisedTime, this.state.raceTime, this.params.courseLength);
        this.hud.refreshPb(this.params.courseLength);
        this.screens.showFinish(this.state, this.params.courseLength, pbResult);
      }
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
