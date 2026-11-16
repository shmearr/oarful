/**
 * Angled overhead rower renderer: sliding seat, legs (thighs + shins),
 * torso, head/visor, and left/right arms reaching to the oar handles.
 * Driven purely by physics state via CameraProjection.
 */

export class RowerRenderer {
  constructor(scene, projection) {
    this.scene = scene;
    this.proj = projection;
    this.graphics = scene.add.graphics().setDepth(3.0);
  }

  update(state, handles) {
    const g = this.graphics;
    g.clear();

    const boat = state.boat;
    const roll = state.balance.roll;
    const seatX = state.rower.seatPos;
    const torsoAngle = state.rower.torsoAngle;

    // 1. Sliding seat
    const seatL = this.proj.projectBoatPoint(boat, roll, seatX, -0.12, 0.19);
    const seatR = this.proj.projectBoatPoint(boat, roll, seatX, 0.12, 0.19);
    g.lineStyle(6, 0x11151c, 1);
    g.beginPath();
    g.moveTo(seatL.x, seatL.y);
    g.lineTo(seatR.x, seatR.y);
    g.strokePath();

    // 2. Legs (foot stretcher toward stern at -0.78m -> knees -> hips on seat)
    const footX = -0.78;
    const legSpan = Math.max(0.25, seatX - footX);
    const kneeLiftZ = 0.20 + Math.max(0.05, 0.34 - legSpan * 0.28);
    const kneeX = (seatX + footX) * 0.5;

    for (const sideY of [-0.09, 0.09]) {
      const pFoot = this.proj.projectBoatPoint(boat, roll, footX, sideY, 0.12);
      const pKnee = this.proj.projectBoatPoint(boat, roll, kneeX, sideY * 1.1, kneeLiftZ);
      const pHip = this.proj.projectBoatPoint(boat, roll, seatX, sideY, 0.21);

      g.lineStyle(5.5, 0x1d3557, 1);
      g.beginPath();
      g.moveTo(pFoot.x, pFoot.y);
      g.lineTo(pKnee.x, pKnee.y);
      g.lineTo(pHip.x, pHip.y);
      g.strokePath();
    }

    // 3. Torso (hips at seat -> shoulders leaning by torsoAngle)
    const torsoLen = 0.62;
    const shoulderX = seatX + Math.sin(torsoAngle) * torsoLen;
    const shoulderZ = 0.22 + Math.cos(torsoAngle) * torsoLen;

    const pHipMid = this.proj.projectBoatPoint(boat, roll, seatX, 0, 0.22);
    const pShoulderMid = this.proj.projectBoatPoint(boat, roll, shoulderX, 0, shoulderZ);
    const pShoulderL = this.proj.projectBoatPoint(boat, roll, shoulderX, 0.14, shoulderZ);
    const pShoulderR = this.proj.projectBoatPoint(boat, roll, shoulderX, -0.14, shoulderZ);

    g.lineStyle(12, 0xe63946, 1);
    g.beginPath();
    g.moveTo(pHipMid.x, pHipMid.y);
    g.lineTo(pShoulderMid.x, pShoulderMid.y);
    g.strokePath();

    // Shoulder bar
    g.lineStyle(7, 0xe63946, 1);
    g.beginPath();
    g.moveTo(pShoulderL.x, pShoulderL.y);
    g.lineTo(pShoulderR.x, pShoulderR.y);
    g.strokePath();

    // 4. Arms reaching to near (+y) and far (-y) oar handles
    if (handles) {
      g.lineStyle(4.5, 0xffcdb2, 1);
      g.beginPath();
      g.moveTo(pShoulderL.x, pShoulderL.y);
      g.lineTo(handles.nearHandle.handleScreen.x, handles.nearHandle.handleScreen.y);
      g.moveTo(pShoulderR.x, pShoulderR.y);
      g.lineTo(handles.farHandle.handleScreen.x, handles.farHandle.handleScreen.y);
      g.strokePath();
    }

    // 5. Head & visor facing stern (-x)
    const headX = shoulderX + Math.sin(torsoAngle * 0.75) * 0.16;
    const headZ = shoulderZ + 0.16;
    const pHead = this.proj.projectBoatPoint(boat, roll, headX, 0, headZ);
    const pVisor = this.proj.projectBoatPoint(boat, roll, headX - 0.11, 0, headZ + 0.02);

    g.fillStyle(0xffcdb2, 1);
    g.lineStyle(2, 0x1d3557, 1);
    g.fillCircle(pHead.x, pHead.y, 7.5);
    g.strokeCircle(pHead.x, pHead.y, 7.5);

    g.lineStyle(4, 0x457b9d, 1);
    g.beginPath();
    g.moveTo(pHead.x, pHead.y);
    g.lineTo(pVisor.x, pVisor.y);
    g.strokePath();
  }
}
