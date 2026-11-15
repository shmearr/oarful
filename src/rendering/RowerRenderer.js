/**
 * Renders the rower: sliding seat, legs, torso, head, and arms.
 * All parts move continuously from physics state (no predefined stroke animations).
 */

export class RowerRenderer {
  constructor(scene, { waterlineY, pixelsPerMetre }) {
    this.scene = scene;
    this.waterlineY = waterlineY;
    this.ppm = pixelsPerMetre;
    this.graphics = scene.add.graphics().setDepth(3);
  }

  update(state, boatScreenX, nearHandle) {
    const g = this.graphics;
    g.clear();

    const roll = state.balance.roll;
    const rollSin = Math.sin(roll);
    const swayY = rollSin * 16;

    // Seat slides along hull (+seatPos => toward bow/right)
    const seatX = boatScreenX - 12 + state.rower.seatPos * (this.ppm * 0.95);
    const seatY = this.waterlineY - 16 + swayY * 0.6;

    // Foot stretcher (fixed in hull toward stern/left? Wait: rower faces stern/left,
    // so feet are toward the stern/left, legs push seat toward bow/right!)
    const footX = boatScreenX - 46;
    const footY = this.waterlineY - 10 + swayY * 0.4;

    // Knee joint solved with simple 2-bone bend
    const midX = (seatX + footX) * 0.5;
    const legSpan = Math.abs(seatX - footX);
    const kneeLift = Math.max(8, 34 - legSpan * 0.32);
    const kneeX = midX - 2;
    const kneeY = Math.min(seatY, footY) - kneeLift;

    // 1. Sliding seat block
    g.fillStyle(0x2b2d42, 1);
    g.fillRoundedRect(seatX - 9, seatY - 3, 18, 6, 2);

    // 2. Legs (shin + thigh)
    g.lineStyle(7, 0x1d3557, 1);
    g.beginPath();
    g.moveTo(footX, footY);
    g.lineTo(kneeX, kneeY);
    g.lineTo(seatX, seatY - 2);
    g.strokePath();

    // 3. Torso (rotates around hip/seat; torsoAngle > 0 leans toward bow/right)
    const torsoLen = 36;
    const hipX = seatX;
    const hipY = seatY - 4;
    const shoulderX = hipX + Math.sin(state.rower.torsoAngle) * torsoLen;
    const shoulderY = hipY - Math.cos(state.rower.torsoAngle) * torsoLen + swayY * 0.5;

    g.lineStyle(10, 0xe63946, 1);
    g.beginPath();
    g.moveTo(hipX, hipY);
    g.lineTo(shoulderX, shoulderY);
    g.strokePath();

    // 4. Head (facing stern/left)
    const headX = shoulderX + Math.sin(state.rower.torsoAngle * 0.7) * 11;
    const headY = shoulderY - 11;
    g.fillStyle(0xffcdb2, 1);
    g.lineStyle(2, 0x1d3557, 1);
    g.fillCircle(headX, headY, 8);
    g.strokeCircle(headX, headY, 8);

    // Visor / cap facing stern (left)
    g.fillStyle(0x457b9d, 1);
    g.fillRect(headX - 11, headY - 6, 10, 4);

    // 5. Arms reaching to near oar handle
    const handX = nearHandle ? nearHandle.handleX : shoulderX - 16;
    const handY = nearHandle ? nearHandle.handleY : shoulderY + 12;
    const elbowX = (shoulderX + handX) * 0.5 + 3;
    const elbowY = (shoulderY + handY) * 0.5 + 6;

    g.lineStyle(5, 0xffcdb2, 1);
    g.beginPath();
    g.moveTo(shoulderX, shoulderY + 2);
    g.lineTo(elbowX, elbowY);
    g.lineTo(handX, handY);
    g.strokePath();
  }
}
