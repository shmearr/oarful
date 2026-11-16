/**
 * Unified 3D-to-2D angled overhead camera and projection helper.
 * Translates world coordinates (metres: +x down-course, +y starboard, +z up)
 * into screen coordinates without modifying any physics state.
 */

import { CAMERA_CONFIG } from '../config/camera.js';

export class CameraProjection {
  constructor(width, height, cfg = CAMERA_CONFIG) {
    this.width = width;
    this.height = height;
    this.cfg = cfg;

    this.originX = width * 0.44;
    this.originY = height * 0.50;
    this.ppm = cfg.pixelsPerMetre;

    const pitchRad = (cfg.pitchDeg * Math.PI) / 180;
    this.yScale = Math.sin(pitchRad); // Water-plane foreshortening (~0.906 at 65 deg)
    this.zScaleY = Math.cos(pitchRad); // Vertical height projection (~0.423 at 65 deg)
    this.zScaleX = cfg.zOffsetXRatio;

    this.camX = cfg.forwardLeadM;
    this.camY = 0;
  }

  reset(boat) {
    this.camX = boat.x + this.cfg.forwardLeadM;
    this.camY = boat.y * this.cfg.lateralFollowRatio;
  }

  update(boat, dt) {
    const targetX = boat.x + this.cfg.forwardLeadM + boat.vx * this.cfg.lookAheadSec;
    const targetY = boat.y * this.cfg.lateralFollowRatio + boat.vy * this.cfg.lookAheadSec * 0.4;

    const alpha = 1 - Math.exp(-this.cfg.followStiffness * Math.max(dt, 0));
    this.camX += (targetX - this.camX) * alpha;
    this.camY += (targetY - this.camY) * alpha;
  }

  project(worldX, worldY, worldZ = 0) {
    const dx = worldX - this.camX;
    const dy = worldY - this.camY;
    return {
      x: this.originX + (dx + worldZ * this.zScaleX) * this.ppm,
      y: this.originY + (dy * this.yScale - worldZ * this.zScaleY) * this.ppm
    };
  }

  /**
   * Transforms a point in boat-local coordinates (x: bow+, y: starboard+, z: up+)
   * into world coordinates using boat.x, boat.y, boat.heading, and balance.roll.
   */
  boatToWorld(boat, roll, localX, localY, localZ = 0) {
    const cosR = Math.cos(roll);
    const sinR = Math.sin(roll);
    const rolledY = localY * cosR - localZ * sinR;
    const rolledZ = localY * sinR + localZ * cosR;

    const cosH = Math.cos(boat.heading);
    const sinH = Math.sin(boat.heading);
    return {
      x: boat.x + localX * cosH - rolledY * sinH,
      y: boat.y + localX * sinH + rolledY * cosH,
      z: rolledZ
    };
  }

  projectBoatPoint(boat, roll, localX, localY, localZ = 0) {
    const w = this.boatToWorld(boat, roll, localX, localY, localZ);
    return this.project(w.x, w.y, w.z);
  }
}
