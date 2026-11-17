/**
 * Angled overhead water, course, buoy, velocity-wake, ripple, and splash renderer.
 * Uses CameraProjection so all world features align with the 3/4 overhead camera.
 */

import { CAMERA_CONFIG } from '../config/camera.js';
import { PHYSICS_CONFIG } from '../config/physics.js';

export class WaterRenderer {
  constructor(scene, projection) {
    this.scene = scene;
    this.proj = projection;

    this.bgGraphics = scene.add.graphics().setDepth(0);
    this.courseGraphics = scene.add.graphics().setDepth(1);
    this.wakeGraphics = scene.add.graphics().setDepth(1.5);
    this.particleGraphics = scene.add.graphics().setDepth(6);

    const textResolution = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 2) : 2;
    this.courseLength = PHYSICS_CONFIG.courseLength;
    this.markerLabels = [];
    for (let m = 0; m <= 500; m += 50) {
      const label = scene.add.text(0, 0, m === 0 ? 'START' : `${m}m`, {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#d8f3dc',
        backgroundColor: '#071e3dcc',
        padding: { x: 6, y: 3 },
        resolution: textResolution
      }).setOrigin(0.5, 0).setDepth(1.2);
      this.markerLabels.push({ metre: m, text: label });
    }
    this.setCourseLength(this.courseLength);

    this.splashes = [];
    this.puddles = [];
    this.puddleTimer = 0;
    this.wakePoints = [];
    this.wakeTimer = 0;
    this.prevNearEngaged = false;
    this.prevFarEngaged = false;
    this.prevNearCrab = false;
    this.prevFarCrab = false;

    this._drawWaterBase();
  }

  _drawWaterBase() {
    const g = this.bgGraphics;
    g.clear();
    g.fillGradientStyle(0x0b3954, 0x0b3954, 0x082a40, 0x082a40, 1);
    g.fillRect(0, 0, this.proj.width, this.proj.height);
  }

  setCourseLength(courseLength) {
    this.courseLength = courseLength;
    for (const item of this.markerLabels) {
      const m = item.metre;
      const isFinish = m === courseLength;
      item.text.setText(m === 0 ? 'START' : isFinish ? `FINISH ${courseLength}m` : `${m}m`);
      item.text.setColor(isFinish ? '#ffd166' : '#d8f3dc');
    }
  }

  reset() {
    this.splashes = [];
    this.puddles = [];
    this.puddleTimer = 0;
    this.wakePoints = [];
    this.wakeTimer = 0;
    this.prevNearEngaged = false;
    this.prevFarEngaged = false;
    this.prevNearCrab = false;
    this.prevFarCrab = false;
  }

  spawnSplash(worldX, worldY, count, intensity = 1, color = 0xe0fbfc) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (0.6 + Math.random() * 1.9) * intensity;
      this.splashes.push({
        wx: worldX + (Math.random() - 0.5) * 0.25,
        wy: worldY + (Math.random() - 0.5) * 0.25,
        wz: 0.05,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        vz: (1.2 + Math.random() * 2.2) * intensity,
        life: 0.35 + Math.random() * 0.28,
        maxLife: 0.63,
        radius: 2 + Math.random() * 3,
        color
      });
    }
  }

  _getBladeWorldPos(boat, roll, oar, sideSign) {
    const localX = -Math.sin(oar.angle) * PHYSICS_CONFIG.oarOutboard;
    const localY = sideSign * (PHYSICS_CONFIG.riggerHalfSpan + Math.cos(oar.angle) * PHYSICS_CONFIG.oarOutboard);
    return this.proj.boatToWorld(boat, roll, localX, localY, 0);
  }

  update(state, dt) {
    const boat = state.boat;
    const roll = state.balance.roll;
    const cg = this.courseGraphics;
    cg.clear();

    // Visible world bounds around camera
    const minWX = this.proj.camX - 18;
    const maxWX = this.proj.camX + 24;
    const minWY = this.proj.camY - 14;
    const maxWY = this.proj.camY + 14;

    // 1. Subtle procedural water wavelets locked to world coordinates
    const step = CAMERA_CONFIG.waterGridSpacingM;
    const startGX = Math.floor(minWX / step) * step;
    const startGY = Math.floor(minWY / step) * step;
    cg.lineStyle(1.5, 0x4ea8de, 0.16);
    for (let gx = startGX; gx <= maxWX; gx += step) {
      for (let gy = startGY; gy <= maxWY; gy += step) {
        const stagger = (Math.round(gy / step) % 2) * (step * 0.5);
        const p1 = this.proj.project(gx + stagger, gy, 0);
        const p2 = this.proj.project(gx + stagger + 1.1, gy, 0);
        cg.beginPath();
        cg.moveTo(p1.x, p1.y);
        cg.lineTo(p2.x, p2.y);
        cg.strokePath();
      }
    }

    // 2. Course lane lines (±6m buoys) & centreline
    const halfW = PHYSICS_CONFIG.laneHalfWidth;
    const drawCourseLine = (yVal, color, alpha, widthPx) => {
      const a = this.proj.project(Math.max(-10, minWX), yVal, 0);
      const b = this.proj.project(Math.min(520, maxWX), yVal, 0);
      cg.lineStyle(widthPx, color, alpha);
      cg.beginPath();
      cg.moveTo(a.x, a.y);
      cg.lineTo(b.x, b.y);
      cg.strokePath();
    };

    drawCourseLine(0, 0x90e0ef, 0.22, 1.5);
    drawCourseLine(-halfW, 0xffd166, 0.45, 2);
    drawCourseLine(halfW, 0xffd166, 0.45, 2);

    // 3. 3D-projected floating buoys along ±6m lines
    const bStep = CAMERA_CONFIG.buoySpacingM;
    const startBX = Math.max(0, Math.floor(minWX / bStep) * bStep);
    const endBX = Math.min(this.courseLength, Math.ceil(maxWX / bStep) * bStep);
    for (let bx = startBX; bx <= endBX; bx += bStep) {
      for (const by of [-halfW, halfW]) {
        const shadow = this.proj.project(bx, by, 0);
        const top = this.proj.project(bx, by, 0.14);
        cg.fillStyle(0x031926, 0.45);
        cg.fillEllipse(shadow.x, shadow.y + 2, 11, 7);
        cg.fillStyle(bx === 0 ? 0x06d6a0 : bx === this.courseLength ? 0xff595e : 0xff9f1c, 1);
        cg.fillCircle(top.x, top.y, 5);
        cg.fillStyle(0xffffff, 0.55);
        cg.fillCircle(top.x - 1.5, top.y - 1.5, 1.8);
      }
    }

    // 4. 50m distance lines & start/finish markers
    for (const item of this.markerLabels) {
      const m = item.metre;
      if (m <= this.courseLength && m >= minWX - 2 && m <= maxWX + 2) {
        const isFinish = m === this.courseLength;
        const pTop = this.proj.project(m, -halfW, 0);
        const pBot = this.proj.project(m, halfW, 0);
        cg.lineStyle(m === 0 || isFinish ? 3 : 1.5, isFinish ? 0xffd166 : 0xffffff, m === 0 || isFinish ? 0.65 : 0.25);
        cg.beginPath();
        cg.moveTo(pTop.x, pTop.y);
        cg.lineTo(pBot.x, pBot.y);
        cg.strokePath();

        item.text.setVisible(true);
        item.text.setPosition(Math.round(pTop.x), Math.round(pTop.y + 8));
      } else {
        item.text.setVisible(false);
      }
    }

    // 5. Velocity-aligned stern wake & hull ripples
    this.wakeTimer += dt;
    if (this.wakeTimer >= CAMERA_CONFIG.wakeSampleIntervalSec && boat.speed > 0.25) {
      this.wakeTimer = 0;
      const stern = this.proj.boatToWorld(boat, 0, -PHYSICS_CONFIG.sternOffset, 0, 0);
      this.wakePoints.push({
        wx: stern.x,
        wy: stern.y,
        speed: boat.speed,
        age: 0
      });
      if (this.wakePoints.length > CAMERA_CONFIG.wakeMaxPoints) {
        this.wakePoints.shift();
      }
    }

    const wg = this.wakeGraphics;
    wg.clear();

    for (let i = this.wakePoints.length - 1; i >= 0; i--) {
      const wp = this.wakePoints[i];
      wp.age += dt;
      if (wp.age > 2.2) {
        this.wakePoints.splice(i, 1);
      }
    }

    for (let i = 1; i < this.wakePoints.length; i++) {
      const a = this.wakePoints[i - 1];
      const b = this.wakePoints[i];
      const lifeRatio = Math.max(0, 1 - b.age / 2.2);
      const spread = b.age * 0.45;
      const pA1 = this.proj.project(a.wx, a.wy - spread * 0.5, 0);
      const pB1 = this.proj.project(b.wx, b.wy - spread, 0);
      const pA2 = this.proj.project(a.wx, a.wy + spread * 0.5, 0);
      const pB2 = this.proj.project(b.wx, b.wy + spread, 0);

      wg.lineStyle(2, 0xcaf0f8, lifeRatio * 0.35);
      wg.beginPath();
      wg.moveTo(pA1.x, pA1.y);
      wg.lineTo(pB1.x, pB1.y);
      wg.moveTo(pA2.x, pA2.y);
      wg.lineTo(pB2.x, pB2.y);
      wg.strokePath();
    }

    // Bow wave V-ripples when moving
    if (boat.speed > 0.4) {
      const bow = this.proj.boatToWorld(boat, 0, PHYSICS_CONFIG.bowOffset, 0, 0);
      const bowLeft = this.proj.boatToWorld(boat, 0, PHYSICS_CONFIG.bowOffset - 1.6, -0.7, 0);
      const bowRight = this.proj.boatToWorld(boat, 0, PHYSICS_CONFIG.bowOffset - 1.6, 0.7, 0);
      const pb = this.proj.project(bow.x, bow.y, 0);
      const pl = this.proj.project(bowLeft.x, bowLeft.y, 0);
      const pr = this.proj.project(bowRight.x, bowRight.y, 0);

      const alpha = Math.min(0.65, boat.speed / 6.0);
      wg.lineStyle(2, 0xe0fbfc, alpha);
      wg.beginPath();
      wg.moveTo(pl.x, pl.y);
      wg.lineTo(pb.x, pb.y);
      wg.lineTo(pr.x, pr.y);
      wg.strokePath();
    }

    // 6. Blade entry splashes, drive disturbance, and crab splashes
    const near = state.oars.near;
    const far = state.oars.far;
    const nearBladeW = this._getBladeWorldPos(boat, roll, near, 1);
    const farBladeW = this._getBladeWorldPos(boat, roll, far, -1);

    if (near.engaged && !this.prevNearEngaged) {
      this.spawnSplash(nearBladeW.x, nearBladeW.y, 9, 0.9);
    }
    if (far.engaged && !this.prevFarEngaged) {
      this.spawnSplash(farBladeW.x, farBladeW.y, 9, 0.9);
    }
    this.prevNearEngaged = near.engaged;
    this.prevFarEngaged = far.engaged;

    // Drive water disturbance puddles (fading oar swirls left in the water)
    this.puddleTimer += dt;
    const spawnPuddle = this.puddleTimer >= 0.06;
    if (spawnPuddle) this.puddleTimer = 0;

    for (const [oar, bw] of [[near, nearBladeW], [far, farBladeW]]) {
      if (oar.engaged && Math.abs(oar.angularVelocity) > 0.6) {
        const p = this.proj.project(bw.x, bw.y, 0);
        wg.lineStyle(1.8, 0xcaf0f8, 0.45);
        wg.strokeEllipse(p.x, p.y, 18, 12);
        if (spawnPuddle) {
          this.puddles.push({ wx: bw.x, wy: bw.y, age: 0, maxAge: 0.9 });
        }
      }
    }

    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const pd = this.puddles[i];
      pd.age += dt;
      if (pd.age >= pd.maxAge) {
        this.puddles.splice(i, 1);
        continue;
      }
      const ratio = 1 - pd.age / pd.maxAge;
      const r = 10 + pd.age * 22;
      const p = this.proj.project(pd.wx, pd.wy, 0);
      wg.lineStyle(1.4, 0x90e0ef, ratio * 0.35);
      wg.strokeEllipse(p.x, p.y, r, r * 0.62);
    }

    // Dramatic crab splashes
    const nearCrab = near.crabSeverity > 0.25;
    const farCrab = far.crabSeverity > 0.25;
    if (nearCrab && !this.prevNearCrab) {
      this.spawnSplash(nearBladeW.x, nearBladeW.y, 26, 1.8, 0xffffff);
    }
    if (farCrab && !this.prevFarCrab) {
      this.spawnSplash(farBladeW.x, farBladeW.y, 26, 1.8, 0xffffff);
    }
    this.prevNearCrab = nearCrab;
    this.prevFarCrab = farCrab;

    // Update & draw 3D splash droplets
    const pg = this.particleGraphics;
    pg.clear();
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.splashes.splice(i, 1);
        continue;
      }
      sp.vz -= 7.5 * dt;
      sp.wx += sp.vx * dt;
      sp.wy += sp.vy * dt;
      sp.wz = Math.max(0, sp.wz + sp.vz * dt);
      const p = this.proj.project(sp.wx, sp.wy, sp.wz);
      const alpha = Math.max(0, sp.life / sp.maxLife);
      pg.fillStyle(sp.color, alpha);
      pg.fillCircle(p.x, p.y, sp.radius);
    }
  }
}
