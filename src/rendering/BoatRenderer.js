/**
 * Renders the single scull hull, gunwale roll skew, and independent near/far oars.
 */

export class BoatRenderer {
  constructor(scene, { waterlineY, pixelsPerMetre }) {
    this.scene = scene;
    this.waterlineY = waterlineY;
    this.ppm = pixelsPerMetre;

    this.farOarGraphics = scene.add.graphics().setDepth(1);
    this.hullGraphics = scene.add.graphics().setDepth(2);
    this.nearOarGraphics = scene.add.graphics().setDepth(4);
  }

  _drawOar(g, oar, pivotX, pivotY, isNear, roll) {
    // Oar geometry in side view:
    // angle < 0 => blade swept toward bow (right); angle > 0 => blade swept toward stern (left)
    const inboardPx = 40;
    const outboardPx = 98;

    // Perspective foreshortening as oar sweeps perpendicular vs parallel to hull
    const sweepX = -Math.sin(oar.angle); // -1 at stern (+angle), +1 at bow (-angle)
    const bladeDepthPx = oar.depth * 115;

    const handleX = pivotX - sweepX * inboardPx;
    const handleY = pivotY - 8 - oar.depth * 22;

    const bladeX = pivotX + sweepX * outboardPx;
    const bladeY = this.waterlineY + bladeDepthPx + (isNear ? 4 : -6) + Math.sin(roll) * (isNear ? 12 : -12);

    const isCrab = oar.crabSeverity > 0.15;
    const shaftColor = isCrab ? 0xff595e : (isNear ? 0xf4a261 : 0x9c6644);
    const bladeColor = isCrab ? 0xff0033 : (isNear ? 0xe76f51 : 0x7f4f24);

    // Shaft
    g.lineStyle(isNear ? 4 : 3, shaftColor, isNear ? 1 : 0.85);
    g.beginPath();
    g.moveTo(handleX, handleY);
    g.lineTo(bladeX, bladeY);
    g.strokePath();

    // Handle grip
    g.lineStyle(isNear ? 6 : 5, 0x264653, 1);
    g.beginPath();
    g.moveTo(handleX, handleY);
    g.lineTo(handleX + (pivotX - handleX) * 0.28, handleY + (pivotY - handleY) * 0.28);
    g.strokePath();

    // Blade spoon
    g.fillStyle(bladeColor, oar.engaged ? 0.9 : 1);
    g.fillRoundedRect(bladeX - 10, bladeY - 4, 20, 8, 3);

    // Subtle water engagement ring
    if (oar.engaged) {
      g.lineStyle(2, 0xe0fbfc, 0.75);
      g.strokeEllipse(bladeX, this.waterlineY + (isNear ? 2 : -2), 18, 6);
    }

    return { handleX, handleY };
  }

  update(state, boatScreenX) {
    const roll = state.balance.roll;
    const rollSin = Math.sin(roll);
    const halfLengthPx = 4.1 * this.ppm;

    // 1. Far oar (behind hull and rower)
    this.farOarGraphics.clear();
    const farPivotY = this.waterlineY - 14 - rollSin * 14;
    this._drawOar(this.farOarGraphics, state.oars.far, boatScreenX + 6, farPivotY, false, roll);

    // 2. Hull (bow on right, stern on left)
    const hg = this.hullGraphics;
    hg.clear();

    const bowX = boatScreenX + halfLengthPx;
    const sternX = boatScreenX - halfLengthPx;
    const hullRollOffset = rollSin * 10;
    const hullTopY = this.waterlineY - 12 + hullRollOffset;
    const hullBottomY = this.waterlineY + 7 + hullRollOffset * 0.4;

    // Main hull shell
    hg.fillStyle(0xf8f9fa, 1);
    hg.lineStyle(2, 0x1d3557, 1);
    hg.beginPath();
    hg.moveTo(sternX, hullTopY + 3);
    hg.lineTo(boatScreenX - halfLengthPx * 0.65, hullBottomY);
    hg.lineTo(boatScreenX + halfLengthPx * 0.65, hullBottomY);
    hg.lineTo(bowX, hullTopY - 2);
    hg.lineTo(bowX - 18, hullTopY);
    hg.lineTo(sternX + 12, hullTopY);
    hg.closePath();
    hg.fillPath();
    hg.strokePath();

    // Gunwale stripe & roll shading (reveals deck tilt when rolling)
    hg.fillStyle(rollSin > 0 ? 0x457b9d : 0xa8dadc, 0.85);
    hg.fillRect(sternX + 18, hullTopY - 2, halfLengthPx * 2 - 36, 4 + Math.abs(rollSin) * 5);

    // Rigger triangle (near side)
    const nearPivotX = boatScreenX + 4;
    const nearPivotY = this.waterlineY - 12 + rollSin * 14;
    hg.lineStyle(2, 0x495057, 1);
    hg.beginPath();
    hg.moveTo(boatScreenX - 18, hullTopY);
    hg.lineTo(nearPivotX, nearPivotY);
    hg.lineTo(boatScreenX + 24, hullTopY);
    hg.strokePath();

    // 3. Near oar (in front of rower)
    this.nearOarGraphics.clear();
    const nearHandle = this._drawOar(this.nearOarGraphics, state.oars.near, nearPivotX, nearPivotY, true, roll);

    return {
      nearHandle,
      hullTopY
    };
  }
}
