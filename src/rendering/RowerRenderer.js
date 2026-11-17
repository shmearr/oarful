/**
 * Angled overhead rower renderer (Option 1: High-Contrast Racing Shell):
 * Sliding seat, bright cyan shorts/thighs, peach shins, white shoes on footplate,
 * shaped coral-red sleeveless singlet torso, head/visor, and arms to oar handles.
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

    // 1. Sliding seat (dark slate pad on the silver tracks)
    const seatL = this.proj.projectBoatPoint(boat, roll, seatX, -0.11, 0.19);
    const seatR = this.proj.projectBoatPoint(boat, roll, seatX, 0.11, 0.19);
    g.lineStyle(7, 0x0b132b, 1);
    g.beginPath();
    g.moveTo(seatL.x, seatL.y);
    g.lineTo(seatR.x, seatR.y);
    g.strokePath();

    // 2. High-contrast legs: separated white shoes -> peach shins -> cyan shorts/thighs -> hips
    const footX = -0.78;
    const legSpan = Math.max(0.25, seatX - footX);
    const kneeLiftZ = 0.21 + Math.max(0.05, 0.36 - legSpan * 0.30);
    const kneeX = (seatX + footX) * 0.5;

    for (const sideY of [-0.095, 0.095]) {
      const pFoot = this.proj.projectBoatPoint(boat, roll, footX, sideY * 1.12, 0.14);
      const pAnkle = this.proj.projectBoatPoint(boat, roll, footX + 0.07, sideY * 1.12, 0.18);
      const pKnee = this.proj.projectBoatPoint(boat, roll, kneeX, sideY * 1.22, kneeLiftZ);
      const pHip = this.proj.projectBoatPoint(boat, roll, seatX, sideY * 0.95, 0.21);

      // Sleek separated white rowing shoe at footplate
      g.fillStyle(0xf8f9fa, 1);
      g.lineStyle(1.2, 0x1d3557, 1);
      g.fillEllipse(pFoot.x, pFoot.y, 5.5, 3.6);
      g.strokeEllipse(pFoot.x, pFoot.y, 5.5, 3.6);

      // Peach lower leg (shin)
      g.lineStyle(3.8, 0xffcdb2, 1);
      g.beginPath();
      g.moveTo(pAnkle.x, pAnkle.y);
      g.lineTo(pKnee.x, pKnee.y);
      g.strokePath();

      // Bright cyan shorts / thigh
      g.lineStyle(5.5, 0x38bdf8, 1);
      g.beginPath();
      g.moveTo(pHip.x, pHip.y);
      g.lineTo(pKnee.x, pKnee.y);
      g.strokePath();

      // Knee joint cap
      g.fillStyle(0x7dd3fc, 1);
      g.fillCircle(pKnee.x, pKnee.y, 2.8);
    }

    // 3. Shaped coral-red sleeveless singlet torso (hips -> shoulders)
    const torsoLen = 0.62;
    const shoulderX = seatX + Math.sin(torsoAngle) * torsoLen;
    const shoulderZ = 0.22 + Math.cos(torsoAngle) * torsoLen;

    const pHipL = this.proj.projectBoatPoint(boat, roll, seatX, 0.10, 0.22);
    const pHipR = this.proj.projectBoatPoint(boat, roll, seatX, -0.10, 0.22);
    const pShoulderL = this.proj.projectBoatPoint(boat, roll, shoulderX, 0.15, shoulderZ);
    const pShoulderR = this.proj.projectBoatPoint(boat, roll, shoulderX, -0.15, shoulderZ);

    g.fillStyle(0xef4444, 1);
    g.lineStyle(1.5, 0x991b1b, 0.9);
    g.beginPath();
    g.moveTo(pHipL.x, pHipL.y);
    g.lineTo(pShoulderL.x, pShoulderL.y);
    g.lineTo(pShoulderR.x, pShoulderR.y);
    g.lineTo(pHipR.x, pHipR.y);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // 4. Arms reaching from shoulders to near (+y) and far (-y) oar handles
    if (handles) {
      g.lineStyle(4.5, 0xffcdb2, 1);
      g.beginPath();
      g.moveTo(pShoulderL.x, pShoulderL.y);
      g.lineTo(handles.nearHandle.handleScreen.x, handles.nearHandle.handleScreen.y);
      g.moveTo(pShoulderR.x, pShoulderR.y);
      g.lineTo(handles.farHandle.handleScreen.x, handles.farHandle.handleScreen.y);
      g.strokePath();
    }

    // 5. Head & full rowing cap (white crown + royal-blue brim facing stern -x)
    const headX = shoulderX + Math.sin(torsoAngle * 0.75) * 0.16;
    const headZ = shoulderZ + 0.16;
    const pHead = this.proj.projectBoatPoint(boat, roll, headX, 0, headZ);
    const pCapTop = this.proj.projectBoatPoint(boat, roll, headX + 0.02, 0, headZ + 0.04);
    const pVisorTip = this.proj.projectBoatPoint(boat, roll, headX - 0.14, 0, headZ + 0.02);
    const pVisorL = this.proj.projectBoatPoint(boat, roll, headX - 0.05, 0.09, headZ + 0.02);
    const pVisorR = this.proj.projectBoatPoint(boat, roll, headX - 0.05, -0.09, headZ + 0.02);

    // Face / head base
    g.fillStyle(0xffcdb2, 1);
    g.lineStyle(1.8, 0x1d3557, 1);
    g.fillCircle(pHead.x, pHead.y, 7.5);
    g.strokeCircle(pHead.x, pHead.y, 7.5);

    // Cap crown (white with navy outline)
    g.fillStyle(0xf8f9fa, 1);
    g.lineStyle(1.5, 0x1d4ed8, 1);
    g.fillCircle(pCapTop.x, pCapTop.y, 6.2);
    g.strokeCircle(pCapTop.x, pCapTop.y, 6.2);

    // Cap brim / visor pointing stern (-x)
    g.fillStyle(0x2563eb, 1);
    g.beginPath();
    g.moveTo(pVisorL.x, pVisorL.y);
    g.lineTo(pVisorTip.x, pVisorTip.y);
    g.lineTo(pVisorR.x, pVisorR.y);
    g.closePath();
    g.fillPath();
  }
}
