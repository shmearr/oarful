/**
 * Top-down lane & heading inset map.
 * Shows lateral position within the 12m course (±6m buoys) and boat heading.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';

export class InsetMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  update(state) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Water background
    ctx.fillStyle = '#0b2545';
    ctx.fillRect(0, 0, w, h);

    // Map lateral y (-10m..+10m) to vertical canvas axis, +x (course) to right
    const halfViewM = 9.0;
    const yToPx = (y) => h * 0.5 + (y / halfViewM) * (h * 0.45);

    // Buoy lines at -6m and +6m
    const topBuoyY = yToPx(-PHYSICS_CONFIG.laneHalfWidth);
    const botBuoyY = yToPx(PHYSICS_CONFIG.laneHalfWidth);

    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(0, topBuoyY);
    ctx.lineTo(w, topBuoyY);
    ctx.moveTo(0, botBuoyY);
    ctx.lineTo(w, botBuoyY);
    ctx.stroke();

    // Centreline
    ctx.strokeStyle = 'rgba(144, 224, 239, 0.3)';
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    // Boat icon at horizontal centre, vertical = lateral y, rotated by heading
    const bx = w * 0.5;
    const by = Math.max(8, Math.min(h - 8, yToPx(state.boat.y)));

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(state.boat.heading);

    // Hull diamond
    ctx.fillStyle = state.balance.capsized ? '#e63946' : '#f8f9fa';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-16, 0);
    ctx.lineTo(0, -4);
    ctx.closePath();
    ctx.fill();

    // Bow indicator
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(13, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Drift text
    ctx.fillStyle = Math.abs(state.boat.y) > PHYSICS_CONFIG.laneHalfWidth ? '#ff6b6b' : '#cde6f5';
    ctx.font = '10px monospace';
    ctx.fillText(`Y: ${state.boat.y >= 0 ? '+' : ''}${state.boat.y.toFixed(1)}m`, 6, 13);
    const deg = ((state.boat.heading * 180) / Math.PI) % 360;
    ctx.fillText(`HDG: ${deg.toFixed(0)}°`, w - 64, 13);
  }
}
