/**
 * Renders scrolling water, distance markers, start/finish lines, and splash particles.
 */

export class WaterRenderer {
  constructor(scene, { width, height, waterlineY, pixelsPerMetre }) {
    this.scene = scene;
    this.width = width;
    this.height = height;
    this.waterlineY = waterlineY;
    this.ppm = pixelsPerMetre;

    this.bgGraphics = scene.add.graphics().setDepth(0);
    this.courseGraphics = scene.add.graphics().setDepth(0.5);
    this.waterOverlay = scene.add.graphics().setDepth(5);
    this.particleGraphics = scene.add.graphics().setDepth(6);

    this.markerLabels = [];
    for (let m = 0; m <= 500; m += 50) {
      const label = scene.add.text(0, waterlineY - 62, m === 0 ? 'START' : m === 500 ? 'FINISH 500m' : `${m}m`, {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: m === 500 ? '#ffd166' : '#e2f1ff',
        backgroundColor: '#0b2545aa',
        padding: { x: 5, y: 2 }
      }).setOrigin(0.5, 1).setDepth(0.6);
      this.markerLabels.push({ metre: m, text: label });
    }

    this.splashes = [];
    this.prevNearEngaged = false;
    this.prevFarEngaged = false;
    this.prevNearCrab = false;
    this.prevFarCrab = false;

    this._drawStaticBackdrop();
  }

  _drawStaticBackdrop() {
    const g = this.bgGraphics;
    g.clear();
    // Sky
    g.fillStyle(0x8ecae6, 1);
    g.fillRect(0, 0, this.width, this.waterlineY - 35);
    // Far bank
    g.fillStyle(0x2d6a4f, 1);
    g.fillRect(0, this.waterlineY - 45, this.width, 18);
    // Distant shore strip
    g.fillStyle(0x40916c, 1);
    g.fillRect(0, this.waterlineY - 27, this.width, 27);
    // Water body
    g.fillStyle(0x124e78, 1);
    g.fillRect(0, this.waterlineY, this.width, this.height - this.waterlineY);
    // Water surface highlight
    g.fillStyle(0x219ebc, 0.45);
    g.fillRect(0, this.waterlineY, this.width, 6);
  }

  spawnSplash(screenX, screenY, count, intensity = 1) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.2 + Math.random() * 0.6);
      const speed = (45 + Math.random() * 95) * intensity;
      this.splashes.push({
        x: screenX + (Math.random() - 0.5) * 14,
        y: screenY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        radius: 2 + Math.random() * 3
      });
    }
  }

  update(state, boatScreenX, dt) {
    const boatX = state.boat.x;

    // 1. Course markers & scrolling wave ticks
    const cg = this.courseGraphics;
    cg.clear();

    // Distant buoy posts every 25m
    const startM = Math.floor((boatX - 25) / 25) * 25;
    const endM = Math.ceil((boatX + 45) / 25) * 25;
    for (let m = Math.max(0, startM); m <= Math.min(500, endM); m += 25) {
      const sx = boatScreenX + (m - boatX) * this.ppm;
      if (sx < -40 || sx > this.width + 40) continue;

      const isMajor = m % 50 === 0;
      cg.lineStyle(isMajor ? 2 : 1, isMajor ? 0xffffff : 0x90e0ef, isMajor ? 0.65 : 0.35);
      cg.beginPath();
      cg.moveTo(sx, this.waterlineY - (isMajor ? 58 : 34));
      cg.lineTo(sx, this.waterlineY);
      cg.strokePath();

      if (m === 0 || m === 500) {
        cg.fillStyle(m === 500 ? 0xffd166 : 0x06d6a0, 0.9);
        cg.fillCircle(sx, this.waterlineY - 2, 6);
      }
    }

    for (const item of this.markerLabels) {
      const sx = boatScreenX + (item.metre - boatX) * this.ppm;
      if (sx >= -60 && sx <= this.width + 60) {
        item.text.setVisible(true);
        item.text.setX(sx);
      } else {
        item.text.setVisible(false);
      }
    }

    // 2. Scrolling water ripples
    const wg = this.waterOverlay;
    wg.clear();
    wg.lineStyle(2, 0x90e0ef, 0.22);
    const rippleSpacing = 70;
    const offset = ((boatX * this.ppm) % rippleSpacing + rippleSpacing) % rippleSpacing;
    for (let rx = -offset; rx < this.width + rippleSpacing; rx += rippleSpacing) {
      wg.beginPath();
      wg.moveTo(rx, this.waterlineY + 18);
      wg.lineTo(rx + 28, this.waterlineY + 18);
      wg.strokePath();

      wg.beginPath();
      wg.moveTo(rx + 35, this.waterlineY + 44);
      wg.lineTo(rx + 58, this.waterlineY + 44);
      wg.strokePath();
    }

    // 3. Blade entry/exit splashes
    const near = state.oars.near;
    const far = state.oars.far;
    if (near.engaged && !this.prevNearEngaged) {
      const bladeX = boatScreenX + Math.sin(near.angle) * -110;
      this.spawnSplash(bladeX, this.waterlineY + 2, 8, 0.9);
    }
    if (far.engaged && !this.prevFarEngaged) {
      const bladeX = boatScreenX + Math.sin(far.angle) * -110;
      this.spawnSplash(bladeX, this.waterlineY - 4, 7, 0.8);
    }
    this.prevNearEngaged = near.engaged;
    this.prevFarEngaged = far.engaged;

    // Dramatic crab splash bursts
    const nearCrab = near.crabSeverity > 0.25;
    const farCrab = far.crabSeverity > 0.25;
    if (nearCrab && !this.prevNearCrab) {
      const bladeX = boatScreenX + -Math.sin(near.angle) * 98;
      this.spawnSplash(bladeX, this.waterlineY + 2, 26, 1.85);
    }
    if (farCrab && !this.prevFarCrab) {
      const bladeX = boatScreenX + -Math.sin(far.angle) * 98;
      this.spawnSplash(bladeX, this.waterlineY - 4, 24, 1.75);
    }
    this.prevNearCrab = nearCrab;
    this.prevFarCrab = farCrab;

    // Update & draw splash particles
    const pg = this.particleGraphics;
    pg.clear();
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const p = this.splashes[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.splashes.splice(i, 1);
        continue;
      }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = Math.max(0, p.life / p.maxLife);
      pg.fillStyle(0xe0fbfc, alpha);
      pg.fillCircle(p.x, p.y, p.radius);
    }
  }
}
