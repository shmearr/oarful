/**
 * Main Phaser 3 scene: fixed-timestep physics loop (120 Hz), state interpolation,
 * input snapshot wiring, renderers, HUD, inset map, and F2 debug overlay.
 */

import Phaser from 'phaser';
import { PHYSICS_CONFIG } from '../config/physics.js';
import { CAMERA_CONFIG } from '../config/camera.js';
import { cloneState, createInitialState, stepSimulation } from '../physics/simulation.js';
import { InputManager } from '../controls/inputManager.js';
import { CameraProjection } from '../rendering/CameraProjection.js';
import { WaterRenderer } from '../rendering/WaterRenderer.js';
import { BoatRenderer } from '../rendering/BoatRenderer.js';
import { RowerRenderer } from '../rendering/RowerRenderer.js';
import { HudOverlay } from '../ui/HudOverlay.js';
import { InsetMap } from '../ui/InsetMap.js';
import { DebugOverlay } from '../ui/DebugOverlay.js';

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
    this.params = { ...PHYSICS_CONFIG };
    this.state = createInitialState(this.params);
    this.prevState = cloneState(this.state);
    this.accumulator = 0;

    const width = this.scale.width;
    const height = this.scale.height;

    this.projection = new CameraProjection(width, height, CAMERA_CONFIG);
    this.projection.reset(this.state.boat);

    this.waterRenderer = new WaterRenderer(this, this.projection);
    this.boatRenderer = new BoatRenderer(this, this.projection);
    this.rowerRenderer = new RowerRenderer(this, this.projection);

    this.hud = new HudOverlay();
    this.insetMap = new InsetMap(document.getElementById('inset-canvas'));
    this.debugOverlay = new DebugOverlay(this.params);

    this.inputManager = new InputManager({
      onRestart: () => this.resetRace(),
      onToggleDebug: () => this.debugOverlay.toggle()
    });

    this.events.once('shutdown', () => this.inputManager.destroy());
    this.events.once('destroy', () => this.inputManager.destroy());
  }

  resetRace() {
    this.state = createInitialState(this.params);
    this.prevState = cloneState(this.state);
    this.accumulator = 0;
    this.projection.reset(this.state.boat);
    this.waterRenderer.reset();
    this.hud.reset();
  }

  update(_time, deltaMs) {
    const frameDt = Math.min(deltaMs / 1000, this.params.maxFrameDt);
    this.accumulator += frameDt;

    const fixedDt = this.params.fixedDt;
    const input = this.inputManager.getSnapshot();
    let steps = 0;

    while (this.accumulator >= fixedDt && steps < this.params.maxStepsPerFrame) {
      this.prevState = cloneState(this.state);
      stepSimulation(this.state, input, fixedDt, this.params);
      this.accumulator -= fixedDt;
      steps += 1;
    }

    if (steps >= this.params.maxStepsPerFrame) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / fixedDt;
    const renderState = interpolateState(this.prevState, this.state, alpha);

    this.projection.update(renderState.boat, frameDt);
    this.waterRenderer.update(renderState, frameDt);
    const handles = this.boatRenderer.update(renderState);
    this.rowerRenderer.update(renderState, handles);

    this.hud.update(this.state, frameDt);
    this.insetMap.update(this.state);
    this.debugOverlay.update(this.state);
  }
}
