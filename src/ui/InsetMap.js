/**
 * Top-down lane & steering inset map.
 * Displays plain-language heading status, signed off-centre distance,
 * severity-coloured border, visually exaggerated boat angle, and dashed projected path.
 * Presentation-only: never modifies physics state.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { STEERING_CONFIG } from '../config/steering.js';
import { formatOffCentre, getDriftSeverity, getHeadingStatus } from './steeringFeedback.js';

const SEVERITY_COLORS = {
  green: '#06d6a0',
  amber: '#ffd166',
  red: '#ff595e'
};

export class InsetMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.panelEl = document.getElementById('inset-panel');
    this.statusEl = document.getElementById('inset-status');
    this.offCentreEl = document.getElementById('inset-offcentre');
  }

  update(state) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const boat = state.boat;

    // 1. Plain-language status, off-centre readout, and severity border
    const headingStatus = getHeadingStatus(boat.heading, STEERING_CONFIG);
    const severity = getDriftSeverity(boat.y, STEERING_CONFIG);

    if (this.statusEl) {
      this.statusEl.textContent = headingStatus.label;
      this.statusEl.className = `inset-status status-${headingStatus.code}`;
    }
    if (this.offCentreEl) {
      this.offCentreEl.textContent = formatOffCentre(boat.y);
      this.offCentreEl.className = `inset-offcentre severity-text-${severity}`;
    }
    if (this.panelEl) {
      this.panelEl.classList.remove('severity-green', 'severity-amber', 'severity-red');
      this.panelEl.classList.add(`severity-${severity}`);
    }

    // 2. Draw lane, buoys, projected path, and exaggerated boat icon
    ctx.clearRect(0, 0, w, h);

    // Water background
    ctx.fillStyle = '#0b2545';
    ctx.fillRect(0, 0, w, h);

    // Map lateral y (-9m..+9m) to vertical canvas axis; +x (course) to right
    const halfViewM = 9.0;
    const yToPx = (y) => h * 0.5 + (y / halfViewM) * (h * 0.45);

    const topBuoyY = yToPx(-PHYSICS_CONFIG.laneHalfWidth);
    const botBuoyY = yToPx(PHYSICS_CONFIG.laneHalfWidth);

    // Subtle danger zones outside buoys
    ctx.fillStyle = 'rgba(255, 89, 94, 0.14)';
    ctx.fillRect(0, 0, w, topBuoyY);
    ctx.fillRect(0, botBuoyY, w, h - botBuoyY);

    // Buoy lines at -6m and +6m
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(0, topBuoyY);
    ctx.lineTo(w, topBuoyY);
    ctx.moveTo(0, botBuoyY);
    ctx.lineTo(w, botBuoyY);
    ctx.stroke();

    // Centreline
    ctx.strokeStyle = 'rgba(144, 224, 239, 0.35)';
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);

    // Boat position & visually exaggerated angle (3x default, visual-only)
    const bx = w * 0.36;
    const by = Math.max(8, Math.min(h - 8, yToPx(boat.y)));
    const exag = STEERING_CONFIG.visualAngleExaggeration;
    const displayBoatAngle = boat.heading * exag;

    // Travel direction (accounts for both heading and lateral drift velocity vy)
    const travelAngle = boat.speed > 0.25 ? Math.atan2(boat.vy, boat.vx) : boat.heading;
    const displayPathAngle = travelAngle * exag;

    // 3. Projected-path dashed line from the bow
    const bowHalfLenPx = 16;
    const bowX = bx + Math.cos(displayBoatAngle) * bowHalfLenPx;
    const bowY = by + Math.sin(displayBoatAngle) * bowHalfLenPx;

    const lookaheadM = Math.max(
      STEERING_CONFIG.projectedPathMinLengthM,
      boat.speed * STEERING_CONFIG.projectedPathLookaheadSec
    );
    const pathLenPx = Math.min(w * 0.62, lookaheadM * STEERING_CONFIG.projectedPathScalePxPerM);
    const pathEndX = bowX + Math.cos(displayPathAngle) * pathLenPx;
    const pathEndY = bowY + Math.sin(displayPathAngle) * pathLenPx;

    // Check if un-exaggerated physical projection crosses a buoy line
    const projectedPhysicalY = boat.y + boat.vy * STEERING_CONFIG.projectedPathLookaheadSec;
    const willCrossBuoy = Math.abs(projectedPhysicalY) >= PHYSICS_CONFIG.laneHalfWidth;
    const pathColor = willCrossBuoy ? SEVERITY_COLORS.red : SEVERITY_COLORS[severity];

    ctx.save();
    ctx.strokeStyle = pathColor;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(bowX, bowY);
    ctx.lineTo(pathEndX, pathEndY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small target dot at end of projected path
    ctx.fillStyle = pathColor;
    ctx.beginPath();
    ctx.arc(pathEndX, pathEndY, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Exaggerated boat icon
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(displayBoatAngle);

    ctx.fillStyle = state.balance.capsized ? '#e63946' : '#f8f9fa';
    ctx.beginPath();
    ctx.moveTo(bowHalfLenPx, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-bowHalfLenPx, 0);
    ctx.lineTo(0, -4);
    ctx.closePath();
    ctx.fill();

    // Bow dot
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(13, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
