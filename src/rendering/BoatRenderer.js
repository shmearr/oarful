/**
 * Angled overhead racing shell, riggers, oarlocks, oars, blades, and blade water-shadows.
 * Depth-orders far oar, hull, and near oar cleanly using CameraProjection.
 */

import { PHYSICS_CONFIG } from '../config/physics.js';
import { STEERING_CONFIG } from '../config/steering.js';

export class BoatRenderer {
  constructor(scene, projection) {
    this.scene = scene;
    this.proj = projection;

    this.shadowGraphics = scene.add.graphics().setDepth(1.8);
    this.farOarGraphics = scene.add.graphics().setDepth(2.2);
    this.hullGraphics = scene.add.graphics().setDepth(2.5);
    this.nearOarGraphics = scene.add.graphics().setDepth(4.0);

    const textResolution = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 2) : 2;
    const labelStyle = {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#ffffff',
      backgroundColor: '#0b132bcc',
      padding: { x: 4, y: 1 },
      resolution: textResolution
    };
    this.farOarLabel = scene.add.text(0, 0, 'W', labelStyle).setOrigin(0.5, 0.5).setDepth(4.5);
    this.nearOarLabel = scene.add.text(0, 0, 'Q', labelStyle).setOrigin(0.5, 0.5).setDepth(4.5);
  }

  _drawOar(g, shadowG, boat, roll, oar, sideSign) {
    const isNear = sideSign > 0;
    const isCrab = oar.crabSeverity > 0.15;

    // Oarlock pivot on rigger
    const pivotLocalX = 0.20;
    const pivotLocalY = sideSign * PHYSICS_CONFIG.riggerHalfSpan;
    const pivotLocalZ = 0.22;

    // Handle & blade positions from oar.angle and oar.depth
    const sinA = Math.sin(oar.angle);
    const cosA = Math.cos(oar.angle);

    const handleLocalX = pivotLocalX + sinA * PHYSICS_CONFIG.oarInboard;
    const handleLocalY = pivotLocalY - sideSign * cosA * PHYSICS_CONFIG.oarInboard;
    // Handle lifts slightly when blade dips into water (lever seesaw)
    const handleLocalZ = pivotLocalZ + oar.depth * 0.35;

    const bladeLocalX = pivotLocalX - sinA * PHYSICS_CONFIG.oarOutboard;
    const bladeLocalY = pivotLocalY + sideSign * cosA * PHYSICS_CONFIG.oarOutboard;

    // Blade world position: Z is driven by -oar.depth plus hull roll tilt at the oarlock
    const pivotW = this.proj.boatToWorld(boat, roll, pivotLocalX, pivotLocalY, pivotLocalZ);
    const handleW = this.proj.boatToWorld(boat, roll, handleLocalX, handleLocalY, handleLocalZ);
    const bladeFlatW = this.proj.boatToWorld(boat, 0, bladeLocalX, bladeLocalY, 0);
    // Roll tilts the oarlock height slightly; depth moves the blade into/out of water
    const bladeZ = -oar.depth + sideSign * Math.sin(roll) * 0.22;

    const pPivot = this.proj.project(pivotW.x, pivotW.y, pivotW.z);
    const pHandle = this.proj.project(handleW.x, handleW.y, handleW.z);
    const pBlade = this.proj.project(bladeFlatW.x, bladeFlatW.y, bladeZ);
    const pBladeShadow = this.proj.project(bladeFlatW.x, bladeFlatW.y, 0);

    // Water-surface drop shadow when blade is in the air (makes catch/release unmistakable)
    if (!oar.engaged) {
      shadowG.fillStyle(0x031926, 0.38);
      shadowG.fillEllipse(pBladeShadow.x, pBladeShadow.y, 14, 7);
      // Subtle vertical tether hint when very close to water
      if (bladeZ < 0.16) {
        shadowG.lineStyle(1, 0x90e0ef, 0.35);
        shadowG.beginPath();
        shadowG.moveTo(pBlade.x, pBlade.y);
        shadowG.lineTo(pBladeShadow.x, pBladeShadow.y);
        shadowG.strokePath();
      }
    } else {
      // Submerged water-entry ring right on the water surface
      shadowG.lineStyle(2, isCrab ? 0xff595e : 0xe0fbfc, 0.8);
      shadowG.strokeEllipse(pBladeShadow.x, pBladeShadow.y, 16, 10);
    }

    const shaftColor = isCrab ? 0xff595e : (isNear ? 0xf4a261 : 0xd48c55);
    const bladeColor = isCrab ? 0xff0033 : (oar.engaged ? 0x2ec4b6 : (isNear ? 0xe76f51 : 0xb5533a));

    // Oar shaft
    g.lineStyle(isNear ? 4 : 3.5, shaftColor, oar.engaged ? 0.88 : 1);
    g.beginPath();
    g.moveTo(pHandle.x, pHandle.y);
    g.lineTo(pBlade.x, pBlade.y);
    g.strokePath();

    // Handle grip
    g.lineStyle(6, 0x1d3557, 1);
    g.beginPath();
    g.moveTo(pHandle.x, pHandle.y);
    g.lineTo(
      pHandle.x + (pPivot.x - pHandle.x) * 0.25,
      pHandle.y + (pPivot.y - pHandle.y) * 0.25
    );
    g.strokePath();

    // Oarlock pin
    g.fillStyle(0xadb5bd, 1);
    g.fillCircle(pPivot.x, pPivot.y, 3.5);

    // Blade spoon oriented along oar axis
    const dx = pBlade.x - pPivot.x;
    const dy = pBlade.y - pPivot.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const tipX = pBlade.x + ux * 10;
    const tipY = pBlade.y + uy * 10;
    const baseX = pBlade.x - ux * 10;
    const baseY = pBlade.y - uy * 10;

    g.fillStyle(bladeColor, oar.engaged ? 0.78 : 1);
    g.lineStyle(1.5, 0x0b132b, oar.engaged ? 0.5 : 0.9);
    g.beginPath();
    g.moveTo(baseX + nx * 4, baseY + ny * 4);
    g.lineTo(tipX + nx * 5, tipY + ny * 5);
    g.lineTo(tipX - nx * 5, tipY - ny * 5);
    g.lineTo(baseX - nx * 4, baseY - ny * 4);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // Position Q/W oar label along the shaft away from rower & blade
    const labelT = 0.44;
    const lx = pPivot.x + (pBlade.x - pPivot.x) * labelT + nx * (isNear ? 12 : -12);
    const ly = pPivot.y + (pBlade.y - pPivot.y) * labelT + ny * (isNear ? 12 : -12);
    const labelObj = isNear ? this.nearOarLabel : this.farOarLabel;
    labelObj.setPosition(Math.round(lx), Math.round(ly));

    return { handleScreen: pHandle, handleWorld: handleW };
  }

  update(state) {
    const boat = state.boat;
    const roll = state.balance.roll;

    this.shadowGraphics.clear();
    this.farOarGraphics.clear();
    this.hullGraphics.clear();
    this.nearOarGraphics.clear();

    // 1. Hull drop shadow on water
    const sternW = this.proj.projectBoatPoint(boat, 0, -PHYSICS_CONFIG.sternOffset, 0, 0);
    const bowW = this.proj.projectBoatPoint(boat, 0, PHYSICS_CONFIG.bowOffset, 0, 0);
    const midLeftW = this.proj.projectBoatPoint(boat, 0, 0, -0.24, 0);
    const midRightW = this.proj.projectBoatPoint(boat, 0, 0, 0.24, 0);

    this.shadowGraphics.fillStyle(0x031926, 0.35);
    this.shadowGraphics.beginPath();
    this.shadowGraphics.moveTo(sternW.x, sternW.y + 3);
    this.shadowGraphics.lineTo(midLeftW.x, midLeftW.y + 3);
    this.shadowGraphics.lineTo(bowW.x, bowW.y + 3);
    this.shadowGraphics.lineTo(midRightW.x, midRightW.y + 3);
    this.shadowGraphics.closePath();
    this.shadowGraphics.fillPath();

    // 2. Far oar (-y port side)
    const farHandle = this._drawOar(this.farOarGraphics, this.shadowGraphics, boat, roll, state.oars.far, -1);

    // 3. Racing shell hull (3D-projected deck, crisp navy gunwale rails, recessed cockpit, slide tracks, bow ball, riggers)
    const hg = this.hullGraphics;
    const pStern = this.proj.projectBoatPoint(boat, roll, -PHYSICS_CONFIG.sternOffset, 0, 0.14);
    const pBow = this.proj.projectBoatPoint(boat, roll, PHYSICS_CONFIG.bowOffset, 0, 0.14);
    const pAftL = this.proj.projectBoatPoint(boat, roll, -1.6, -0.22, 0.16);
    const pAftR = this.proj.projectBoatPoint(boat, roll, -1.6, 0.22, 0.16);
    const pFwdL = this.proj.projectBoatPoint(boat, roll, 1.6, -0.22, 0.16);
    const pFwdR = this.proj.projectBoatPoint(boat, roll, 1.6, 0.22, 0.16);

    hg.fillStyle(state.balance.capsized ? 0xe63946 : 0xf8f9fa, 1);
    hg.lineStyle(3, 0x16324f, 1); // Crisp dark navy outer gunwale rails
    hg.beginPath();
    hg.moveTo(pStern.x, pStern.y);
    hg.lineTo(pAftL.x, pAftL.y);
    hg.lineTo(pFwdL.x, pFwdL.y);
    hg.lineTo(pBow.x, pBow.y);
    hg.lineTo(pFwdR.x, pFwdR.y);
    hg.lineTo(pAftR.x, pAftR.y);
    hg.closePath();
    hg.fillPath();
    hg.strokePath();

    // Cockpit recess with navy rim
    const cAftL = this.proj.projectBoatPoint(boat, roll, -0.95, -0.15, 0.17);
    const cAftR = this.proj.projectBoatPoint(boat, roll, -0.95, 0.15, 0.17);
    const cFwdL = this.proj.projectBoatPoint(boat, roll, 0.85, -0.15, 0.17);
    const cFwdR = this.proj.projectBoatPoint(boat, roll, 0.85, 0.15, 0.17);
    hg.fillStyle(0x132238, 0.96);
    hg.lineStyle(2, 0x1d4e89, 0.95);
    hg.beginPath();
    hg.moveTo(cAftL.x, cAftL.y);
    hg.lineTo(cFwdL.x, cFwdL.y);
    hg.lineTo(cFwdR.x, cFwdR.y);
    hg.lineTo(cAftR.x, cAftR.y);
    hg.closePath();
    hg.fillPath();
    hg.strokePath();

    // Two parallel silver seat slide tracks inside cockpit
    hg.lineStyle(2, 0xcbd5e1, 0.9);
    for (const trackY of [-0.065, 0.065]) {
      const tAft = this.proj.projectBoatPoint(boat, roll, -0.45, trackY, 0.17);
      const tFwd = this.proj.projectBoatPoint(boat, roll, 0.45, trackY, 0.17);
      hg.beginPath();
      hg.moveTo(tAft.x, tAft.y);
      hg.lineTo(tFwd.x, tFwd.y);
      hg.strokePath();
    }

    // Stern footplate board
    const fpL = this.proj.projectBoatPoint(boat, roll, -0.82, -0.11, 0.17);
    const fpR = this.proj.projectBoatPoint(boat, roll, -0.82, 0.11, 0.17);
    hg.lineStyle(3.5, 0x64748b, 1);
    hg.beginPath();
    hg.moveTo(fpL.x, fpL.y);
    hg.lineTo(fpR.x, fpR.y);
    hg.strokePath();

    // Visible tilt cue along the tipping hull edge (driven by balance.roll / capsizeAngle)
    const rollRatio = Math.min(1, Math.abs(roll) / PHYSICS_CONFIG.capsizeAngle);
    if (rollRatio > 0.08 && !state.balance.capsized) {
      const tipSide = roll >= 0 ? 1 : -1; // +1 = near/bottom edge, -1 = far/top edge
      const pEdgeAft = this.proj.projectBoatPoint(boat, roll, -2.0, tipSide * 0.21, 0.16);
      const pEdgeFwd = this.proj.projectBoatPoint(boat, roll, 2.0, tipSide * 0.21, 0.16);
      let edgeColor = 0x90e0ef;
      let edgeAlpha = 0.25 + rollRatio * 0.4;
      let edgeWidth = 2.5;
      if (rollRatio >= STEERING_CONFIG.balanceDangerRatio) {
        edgeColor = 0xff595e;
        edgeAlpha = 0.92;
        edgeWidth = 4.5;
      } else if (rollRatio >= STEERING_CONFIG.balanceAmberRatio) {
        edgeColor = 0xffd166;
        edgeAlpha = 0.85;
        edgeWidth = 3.5;
      }
      hg.lineStyle(edgeWidth, edgeColor, edgeAlpha);
      hg.beginPath();
      hg.moveTo(pEdgeAft.x, pEdgeAft.y);
      hg.lineTo(pEdgeFwd.x, pEdgeFwd.y);
      hg.strokePath();
    }

    // Bow ball
    hg.fillStyle(0xffd166, 1);
    hg.fillCircle(pBow.x, pBow.y, 3.2);

    // Near & far riggers
    for (const sideSign of [-1, 1]) {
      const pMountA = this.proj.projectBoatPoint(boat, roll, -0.25, sideSign * 0.18, 0.16);
      const pMountB = this.proj.projectBoatPoint(boat, roll, 0.55, sideSign * 0.18, 0.16);
      const pLock = this.proj.projectBoatPoint(boat, roll, 0.20, sideSign * PHYSICS_CONFIG.riggerHalfSpan, 0.22);
      hg.lineStyle(2.2, 0x6c757d, 1);
      hg.beginPath();
      hg.moveTo(pMountA.x, pMountA.y);
      hg.lineTo(pLock.x, pLock.y);
      hg.lineTo(pMountB.x, pMountB.y);
      hg.strokePath();
    }

    // 4. Near oar (+y starboard side)
    const nearHandle = this._drawOar(this.nearOarGraphics, this.shadowGraphics, boat, roll, state.oars.near, 1);

    return { nearHandle, farHandle };
  }
}
