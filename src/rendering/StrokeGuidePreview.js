/**
 * Animated 1.5s loop 2D canvas previews of Oarful's actual boat, oars, rower,
 * water wavelets, bow/stern wake, blade swirl puddles, and entry splashes
 * for the 4-step "THE ROWING STROKE" beginner guide modal.
 */

import { CAMERA_CONFIG } from '../config/camera.js';
import { PHYSICS_CONFIG } from '../config/physics.js';
import { CameraProjection } from './CameraProjection.js';

const LOOP_MS = 1500;
const HOLISTIC_LOOP_MS = 3000;
let guideRafId = null;
let guideStartTime = 0;
let guideLastTime = 0;
let holisticDrift = 0;
let activeVariant = 'step_by_step';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function getBladeLocalPos(oar, sideSign) {
  const pivotLocalX = 0.20;
  const pivotLocalY = sideSign * PHYSICS_CONFIG.riggerHalfSpan;
  const sinA = Math.sin(oar.angle);
  const cosA = Math.cos(oar.angle);
  return {
    x: pivotLocalX - sinA * PHYSICS_CONFIG.oarOutboard,
    y: pivotLocalY + sideSign * cosA * PHYSICS_CONFIG.oarOutboard
  };
}

function drawOar(ctx, proj, boat, oar, sideSign) {
  const isNear = sideSign > 0;
  const pivotLocalX = 0.20;
  const pivotLocalY = sideSign * PHYSICS_CONFIG.riggerHalfSpan;
  const pivotLocalZ = 0.22;

  const sinA = Math.sin(oar.angle);
  const cosA = Math.cos(oar.angle);

  const handleLocalX = pivotLocalX + sinA * PHYSICS_CONFIG.oarInboard;
  const handleLocalY = pivotLocalY - sideSign * cosA * PHYSICS_CONFIG.oarInboard;
  const handleLocalZ = pivotLocalZ + oar.depth * 0.35;

  const bladeLocalX = pivotLocalX - sinA * PHYSICS_CONFIG.oarOutboard;
  const bladeLocalY = pivotLocalY + sideSign * cosA * PHYSICS_CONFIG.oarOutboard;

  const pivotW = proj.boatToWorld(boat, 0, pivotLocalX, pivotLocalY, pivotLocalZ);
  const handleW = proj.boatToWorld(boat, 0, handleLocalX, handleLocalY, handleLocalZ);
  const bladeFlatW = proj.boatToWorld(boat, 0, bladeLocalX, bladeLocalY, 0);
  const bladeZ = -oar.depth;

  const pPivot = proj.project(pivotW.x, pivotW.y, pivotW.z);
  const pHandle = proj.project(handleW.x, handleW.y, handleW.z);
  const pBlade = proj.project(bladeFlatW.x, bladeFlatW.y, bladeZ);
  const pBladeShadow = proj.project(bladeFlatW.x, bladeFlatW.y, 0);

  if (!oar.engaged) {
    ctx.fillStyle = 'rgba(3, 25, 38, 0.45)';
    ctx.beginPath();
    ctx.ellipse(pBladeShadow.x, pBladeShadow.y, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    if (bladeZ < 0.16) {
      ctx.strokeStyle = 'rgba(144, 224, 239, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pBlade.x, pBlade.y);
      ctx.lineTo(pBladeShadow.x, pBladeShadow.y);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = 'rgba(224, 251, 252, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(pBladeShadow.x, pBladeShadow.y, 7.5, 4.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const shaftColor = isNear ? '#f4a261' : '#d48c55';
  const bladeColor = oar.engaged ? '#2ec4b6' : (isNear ? '#e76f51' : '#b5533a');

  ctx.strokeStyle = shaftColor;
  ctx.globalAlpha = oar.engaged ? 0.9 : 1;
  ctx.lineWidth = isNear ? 2.8 : 2.4;
  ctx.beginPath();
  ctx.moveTo(pHandle.x, pHandle.y);
  ctx.lineTo(pBlade.x, pBlade.y);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = '#1d3557';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(pHandle.x, pHandle.y);
  ctx.lineTo(
    pHandle.x + (pPivot.x - pHandle.x) * 0.25,
    pHandle.y + (pPivot.y - pHandle.y) * 0.25
  );
  ctx.stroke();

  ctx.fillStyle = '#adb5bd';
  ctx.beginPath();
  ctx.arc(pPivot.x, pPivot.y, 2.4, 0, Math.PI * 2);
  ctx.fill();

  const dx = pBlade.x - pPivot.x;
  const dy = pBlade.y - pPivot.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const tipX = pBlade.x + ux * 6.5;
  const tipY = pBlade.y + uy * 6.5;
  const baseX = pBlade.x - ux * 6.5;
  const baseY = pBlade.y - uy * 6.5;

  ctx.fillStyle = bladeColor;
  ctx.strokeStyle = '#0b132b';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(baseX + nx * 2.6, baseY + ny * 2.6);
  ctx.lineTo(tipX + nx * 3.4, tipY + ny * 3.4);
  ctx.lineTo(tipX - nx * 3.4, tipY - ny * 3.4);
  ctx.lineTo(baseX - nx * 2.6, baseY - ny * 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  return pHandle;
}

function drawWaterEffects(ctx, proj, boat, pose, driftOffset, cssWidth, cssHeight) {
  // Water gradient matching WaterRenderer._drawWaterBase
  const waterGrad = ctx.createLinearGradient(0, 0, 0, cssHeight);
  waterGrad.addColorStop(0, '#0b3954');
  waterGrad.addColorStop(1, '#082a40');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  // Procedural water wavelets drifting past boat
  const step = 2.6;
  const xSpan = cssWidth > 300 ? 20 : 10;
  const xHalf = xSpan * 0.5;
  const yHalf = cssWidth > 300 ? 4 : 3;
  ctx.strokeStyle = 'rgba(78, 168, 222, 0.18)';
  ctx.lineWidth = 1.2;
  for (let gx = -xHalf; gx <= xHalf + 1; gx += step) {
    for (let gy = -yHalf; gy <= yHalf; gy += step) {
      const stagger = (Math.round(gy / step) % 2) * (step * 0.5);
      const wx = ((((gx + stagger - driftOffset) % xSpan) + xSpan) % xSpan) - xHalf;
      const p1 = proj.project(wx, gy, 0);
      const p2 = proj.project(wx + 0.9, gy, 0);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }

  // Stern V-wake lines & bow wave V-ripples (matching WaterRenderer)
  if (pose.wakeAlpha > 0.02) {
    const sternBase = proj.boatToWorld(boat, 0, -PHYSICS_CONFIG.sternOffset, 0, 0);
    const segments = 5;
    for (let i = 1; i <= segments; i++) {
      const age = i * 0.32;
      const prevAge = (i - 1) * 0.32;
      const lifeRatio = Math.max(0, 1 - age / 2.2) * pose.wakeAlpha;
      const spreadA = prevAge * 0.32;
      const spreadB = age * 0.32;
      const backA = prevAge * 1.15;
      const backB = age * 1.15;

      const pA1 = proj.project(sternBase.x - backA, sternBase.y - spreadA, 0);
      const pB1 = proj.project(sternBase.x - backB, sternBase.y - spreadB, 0);
      const pA2 = proj.project(sternBase.x - backA, sternBase.y + spreadA, 0);
      const pB2 = proj.project(sternBase.x - backB, sternBase.y + spreadB, 0);

      ctx.strokeStyle = `rgba(202, 240, 248, ${lifeRatio * 0.42})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pA1.x, pA1.y);
      ctx.lineTo(pB1.x, pB1.y);
      ctx.moveTo(pA2.x, pA2.y);
      ctx.lineTo(pB2.x, pB2.y);
      ctx.stroke();
    }

    // Bow wave V-ripples
    const bow = proj.boatToWorld(boat, 0, PHYSICS_CONFIG.bowOffset, 0, 0);
    const bowLeft = proj.boatToWorld(boat, 0, PHYSICS_CONFIG.bowOffset - 1.35, -0.58, 0);
    const bowRight = proj.boatToWorld(boat, 0, PHYSICS_CONFIG.bowOffset - 1.35, 0.58, 0);
    const pb = proj.project(bow.x, bow.y, 0);
    const pl = proj.project(bowLeft.x, bowLeft.y, 0);
    const pr = proj.project(bowRight.x, bowRight.y, 0);

    ctx.strokeStyle = `rgba(224, 251, 252, ${pose.wakeAlpha * 0.7})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pl.x, pl.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.lineTo(pr.x, pr.y);
    ctx.stroke();
  }

  // Blade entry ripples & splash droplets (Step 2)
  if (pose.entryRippleAge !== null && pose.entryRippleAge >= 0) {
    const age = pose.entryRippleAge;
    for (const sideSign of [-1, 1]) {
      const bLocal = getBladeLocalPos({ angle: pose.oarAngle }, sideSign);
      const p = proj.project(bLocal.x, bLocal.y, 0);

      // Concentric water-entry rings
      for (const delay of [0, 0.16]) {
        const ringAge = age - delay;
        if (ringAge > 0 && ringAge < 0.75) {
          const ratio = 1 - ringAge / 0.75;
          const r = 6 + ringAge * 20;
          ctx.strokeStyle = `rgba(144, 224, 239, ${ratio * 0.65})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Deterministic arc splash droplets
      if (age < 0.45) {
        const dropAlpha = Math.max(0, 1 - age / 0.45);
        ctx.fillStyle = `rgba(224, 251, 252, ${dropAlpha})`;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + sideSign * 0.4;
          const dist = age * 0.9;
          const z = Math.max(0, 1.4 * age - 3.6 * age * age);
          const sp = proj.project(bLocal.x + Math.cos(a) * dist, bLocal.y + Math.sin(a) * dist, z);
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Trailing oar-blade swirl puddles (Steps 3 & 4)
  if (pose.puddles && pose.puddles.length > 0) {
    for (const pd of pose.puddles) {
      if (pd.age <= 0 || pd.age >= 0.9) continue;
      const ratio = 1 - pd.age / 0.9;
      const r = 7 + pd.age * 16;
      for (const sideSign of [-1, 1]) {
        const bLocal = getBladeLocalPos({ angle: pd.angle }, sideSign);
        const p = proj.project(bLocal.x - pd.driftX, bLocal.y, 0);
        ctx.strokeStyle = `rgba(144, 224, 239, ${ratio * 0.45})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}

function drawStrokePose(canvas, pose, driftOffset, options = {}) {
  const cssWidth = options.cssWidth || 220;
  const cssHeight = options.cssHeight || 132;
  const pixelsPerMetre = options.pixelsPerMetre || 25;
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 2) : 2;
  if (canvas.width !== cssWidth * dpr || canvas.height !== cssHeight * dpr) {
    canvas.width = cssWidth * dpr;
    canvas.height = cssHeight * dpr;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const proj = new CameraProjection(cssWidth, cssHeight, {
    ...CAMERA_CONFIG,
    pixelsPerMetre,
    forwardLeadM: 0
  });
  proj.originX = cssWidth * 0.50;
  proj.originY = cssHeight * 0.52;
  proj.camX = 0.05;
  proj.camY = 0;

  const boat = { x: 0, y: 0, heading: 0 };
  const roll = 0;
  const nearOar = { angle: pose.oarAngle, depth: pose.depth, engaged: pose.engaged };
  const farOar = { angle: pose.oarAngle, depth: pose.depth, engaged: pose.engaged };

  // Water surface, ripples, wake & splashes
  drawWaterEffects(ctx, proj, boat, pose, driftOffset, cssWidth, cssHeight);

  // 1. Hull drop shadow
  const sternW = proj.projectBoatPoint(boat, 0, -PHYSICS_CONFIG.sternOffset, 0, 0);
  const bowW = proj.projectBoatPoint(boat, 0, PHYSICS_CONFIG.bowOffset, 0, 0);
  const midLeftW = proj.projectBoatPoint(boat, 0, 0, -0.24, 0);
  const midRightW = proj.projectBoatPoint(boat, 0, 0, 0.24, 0);
  ctx.fillStyle = 'rgba(3, 25, 38, 0.42)';
  ctx.beginPath();
  ctx.moveTo(sternW.x, sternW.y + 2);
  ctx.lineTo(midLeftW.x, midLeftW.y + 2);
  ctx.lineTo(bowW.x, bowW.y + 2);
  ctx.lineTo(midRightW.x, midRightW.y + 2);
  ctx.closePath();
  ctx.fill();

  // 2. Far oar
  const pFarHandle = drawOar(ctx, proj, boat, farOar, -1);

  // 3. Hull
  const pStern = proj.projectBoatPoint(boat, roll, -PHYSICS_CONFIG.sternOffset, 0, 0.14);
  const pBow = proj.projectBoatPoint(boat, roll, PHYSICS_CONFIG.bowOffset, 0, 0.14);
  const pAftL = proj.projectBoatPoint(boat, roll, -1.6, -0.22, 0.16);
  const pAftR = proj.projectBoatPoint(boat, roll, -1.6, 0.22, 0.16);
  const pFwdL = proj.projectBoatPoint(boat, roll, 1.6, -0.22, 0.16);
  const pFwdR = proj.projectBoatPoint(boat, roll, 1.6, 0.22, 0.16);

  ctx.fillStyle = '#f8f9fa';
  ctx.strokeStyle = '#16324f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pStern.x, pStern.y);
  ctx.lineTo(pAftL.x, pAftL.y);
  ctx.lineTo(pFwdL.x, pFwdL.y);
  ctx.lineTo(pBow.x, pBow.y);
  ctx.lineTo(pFwdR.x, pFwdR.y);
  ctx.lineTo(pAftR.x, pAftR.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit
  const cAftL = proj.projectBoatPoint(boat, roll, -0.95, -0.15, 0.17);
  const cAftR = proj.projectBoatPoint(boat, roll, -0.95, 0.15, 0.17);
  const cFwdL = proj.projectBoatPoint(boat, roll, 0.85, -0.15, 0.17);
  const cFwdR = proj.projectBoatPoint(boat, roll, 0.85, 0.15, 0.17);
  ctx.fillStyle = 'rgba(19, 34, 56, 0.96)';
  ctx.strokeStyle = 'rgba(29, 78, 137, 0.95)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cAftL.x, cAftL.y);
  ctx.lineTo(cFwdL.x, cFwdL.y);
  ctx.lineTo(cFwdR.x, cFwdR.y);
  ctx.lineTo(cAftR.x, cAftR.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Slide tracks
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.9)';
  ctx.lineWidth = 1.4;
  for (const trackY of [-0.065, 0.065]) {
    const tAft = proj.projectBoatPoint(boat, roll, -0.45, trackY, 0.17);
    const tFwd = proj.projectBoatPoint(boat, roll, 0.45, trackY, 0.17);
    ctx.beginPath();
    ctx.moveTo(tAft.x, tAft.y);
    ctx.lineTo(tFwd.x, tFwd.y);
    ctx.stroke();
  }

  // Footplate
  const fpL = proj.projectBoatPoint(boat, roll, -0.82, -0.11, 0.17);
  const fpR = proj.projectBoatPoint(boat, roll, -0.82, 0.11, 0.17);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(fpL.x, fpL.y);
  ctx.lineTo(fpR.x, fpR.y);
  ctx.stroke();

  // Bow ball
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(pBow.x, pBow.y, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Riggers
  ctx.strokeStyle = '#6c757d';
  ctx.lineWidth = 1.6;
  for (const sideSign of [-1, 1]) {
    const pMountA = proj.projectBoatPoint(boat, roll, -0.25, sideSign * 0.18, 0.16);
    const pMountB = proj.projectBoatPoint(boat, roll, 0.55, sideSign * 0.18, 0.16);
    const pLock = proj.projectBoatPoint(boat, roll, 0.20, sideSign * PHYSICS_CONFIG.riggerHalfSpan, 0.22);
    ctx.beginPath();
    ctx.moveTo(pMountA.x, pMountA.y);
    ctx.lineTo(pLock.x, pLock.y);
    ctx.lineTo(pMountB.x, pMountB.y);
    ctx.stroke();
  }

  // 4. Rower
  const seatX = pose.seatPos;
  const torsoAngle = pose.torsoAngle;
  const seatL = proj.projectBoatPoint(boat, roll, seatX, -0.11, 0.19);
  const seatR = proj.projectBoatPoint(boat, roll, seatX, 0.11, 0.19);
  ctx.strokeStyle = '#0b132b';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(seatL.x, seatL.y);
  ctx.lineTo(seatR.x, seatR.y);
  ctx.stroke();

  const footX = -0.78;
  const legSpan = Math.max(0.25, seatX - footX);
  const kneeLiftZ = 0.21 + Math.max(0.05, 0.36 - legSpan * 0.30);
  const kneeX = (seatX + footX) * 0.5;

  for (const sideY of [-0.095, 0.095]) {
    const pFoot = proj.projectBoatPoint(boat, roll, footX, sideY * 1.12, 0.14);
    const pAnkle = proj.projectBoatPoint(boat, roll, footX + 0.07, sideY * 1.12, 0.18);
    const pKnee = proj.projectBoatPoint(boat, roll, kneeX, sideY * 1.22, kneeLiftZ);
    const pHip = proj.projectBoatPoint(boat, roll, seatX, sideY * 0.95, 0.21);

    ctx.fillStyle = '#f8f9fa';
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(pFoot.x, pFoot.y, 3.6, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#ffcdb2';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(pAnkle.x, pAnkle.y);
    ctx.lineTo(pKnee.x, pKnee.y);
    ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(pHip.x, pHip.y);
    ctx.lineTo(pKnee.x, pKnee.y);
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(pKnee.x, pKnee.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Torso
  const torsoLen = 0.62;
  const shoulderX = seatX + Math.sin(torsoAngle) * torsoLen;
  const shoulderZ = 0.22 + Math.cos(torsoAngle) * torsoLen;
  const pHipL = proj.projectBoatPoint(boat, roll, seatX, 0.10, 0.22);
  const pHipR = proj.projectBoatPoint(boat, roll, seatX, -0.10, 0.22);
  const pShoulderL = proj.projectBoatPoint(boat, roll, shoulderX, 0.15, shoulderZ);
  const pShoulderR = proj.projectBoatPoint(boat, roll, shoulderX, -0.15, shoulderZ);

  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pHipL.x, pHipL.y);
  ctx.lineTo(pShoulderL.x, pShoulderL.y);
  ctx.lineTo(pShoulderR.x, pShoulderR.y);
  ctx.lineTo(pHipR.x, pHipR.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 5. Near oar
  const pNearHandle = drawOar(ctx, proj, boat, nearOar, 1);

  ctx.strokeStyle = '#ffcdb2';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pShoulderL.x, pShoulderL.y);
  ctx.lineTo(pNearHandle.x, pNearHandle.y);
  ctx.moveTo(pShoulderR.x, pShoulderR.y);
  ctx.lineTo(pFarHandle.x, pFarHandle.y);
  ctx.stroke();

  // Head & cap
  const headX = shoulderX + Math.sin(torsoAngle * 0.75) * 0.16;
  const headZ = shoulderZ + 0.16;
  const pHead = proj.projectBoatPoint(boat, roll, headX, 0, headZ);
  const pCapTop = proj.projectBoatPoint(boat, roll, headX + 0.02, 0, headZ + 0.04);
  const pVisorTip = proj.projectBoatPoint(boat, roll, headX - 0.14, 0, headZ + 0.02);
  const pVisorL = proj.projectBoatPoint(boat, roll, headX - 0.05, 0.09, headZ + 0.02);
  const pVisorR = proj.projectBoatPoint(boat, roll, headX - 0.05, -0.09, headZ + 0.02);

  ctx.fillStyle = '#ffcdb2';
  ctx.strokeStyle = '#1d3557';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(pHead.x, pHead.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8f9fa';
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(pCapTop.x, pCapTop.y, 4.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.moveTo(pVisorL.x, pVisorL.y);
  ctx.lineTo(pVisorTip.x, pVisorTip.y);
  ctx.lineTo(pVisorR.x, pVisorR.y);
  ctx.closePath();
  ctx.fill();
}

const STEP_ANIMATORS = {
  // Step 1: Slide Forward (Catch) - calm water, fading wake, seat slides sternward with dry blades raised
  'stroke-preview-1': (t) => {
    const p = easeInOut(clamp(t / 0.85, 0, 1));
    return {
      seatPos: lerp(0.32, -0.35, p),
      torsoAngle: lerp(0.40, -0.50, p),
      oarAngle: lerp(0.55, -0.95, p),
      depth: -0.14,
      engaged: false,
      waterDrift: 0.7,
      wakeAlpha: Math.max(0.08, 0.25 * (1 - p)),
      entryRippleAge: null,
      puddles: null
    };
  },

  // Step 2: Dip Oars (Drop Blades) - hold at catch, blades drop into water triggering splash & ripples
  'stroke-preview-2': (t) => {
    const dipProgress = clamp((t - 0.28) / 0.14, 0, 1);
    const depth = lerp(-0.14, 0.16, dipProgress);
    const engaged = depth > 0.005;
    const entryAge = t >= 0.34 ? (t - 0.34) * 1.5 : null;
    return {
      seatPos: -0.35,
      torsoAngle: -0.50,
      oarAngle: -0.95,
      depth,
      engaged,
      waterDrift: 0.5,
      wakeAlpha: 0.12,
      entryRippleAge: entryAge,
      puddles: null
    };
  },

  // Step 3: Drive Back (The Pull) - submerged drive with active oar swirl puddles and bow/stern wake
  'stroke-preview-3': (t) => {
    const p = easeInOut(clamp(t / 0.85, 0, 1));
    const oarAngle = lerp(-0.95, 0.65, p);
    const puddles = [0.12, 0.28, 0.44, 0.60, 0.76].map((spawnT) => {
      const age = (t - spawnT) * 1.5;
      const spawnAngle = lerp(-0.95, 0.65, easeInOut(clamp(spawnT / 0.85, 0, 1)));
      return {
        angle: spawnAngle,
        age,
        driftX: Math.max(0, age) * 1.4
      };
    });
    return {
      seatPos: lerp(-0.35, 0.35, p),
      torsoAngle: lerp(-0.50, 0.45, p),
      oarAngle,
      depth: 0.16,
      engaged: true,
      waterDrift: 3.2,
      wakeAlpha: 0.45 + p * 0.45,
      entryRippleAge: null,
      puddles
    };
  },

  // Step 4: Raise Oars (The Finish) - blades lift clear while trailing puddles and boat wake fade out
  'stroke-preview-4': (t) => {
    const liftProgress = clamp((t - 0.22) / 0.16, 0, 1);
    const depth = lerp(0.16, -0.14, liftProgress);
    const engaged = depth > 0.005;
    const fadeRatio = Math.max(0, 1 - t * 0.85);
    const puddles = [0.0, 0.12].map((spawnT) => {
      const age = 0.20 + (t - spawnT) * 1.2;
      return {
        angle: 0.65,
        age,
        driftX: age * 1.1
      };
    });
    return {
      seatPos: 0.35,
      torsoAngle: 0.45,
      oarAngle: 0.65,
      depth,
      engaged,
      waterDrift: 1.8 * fadeRatio + 0.5,
      wakeAlpha: 0.55 * fadeRatio,
      entryRippleAge: null,
      puddles
    };
  }
};

function getHolisticStrokePose(t) {
  // Continuous 3-second full stroke loop:
  // [0.00, 0.12] Catch: drop both blades into water with entry ripples
  // [0.12, 0.48] Drive: push legs back with submerged blades, bow wake & swirl puddles
  // [0.48, 0.60] Finish: lift blades clean out of water
  // [0.60, 1.00] Recovery: slide forward to catch with blades raised
  if (t < 0.12) {
    const p = easeInOut(t / 0.12);
    const depth = lerp(-0.14, 0.16, p);
    const entryAge = t >= 0.05 ? (t - 0.05) * 3.0 : null;
    return {
      seatPos: -0.35,
      torsoAngle: -0.50,
      oarAngle: -0.95,
      depth,
      engaged: depth > 0.005,
      waterDrift: 1.4,
      wakeAlpha: 0.25,
      entryRippleAge: entryAge,
      puddles: null
    };
  }

  if (t < 0.48) {
    const p = easeInOut((t - 0.12) / 0.36);
    const oarAngle = lerp(-0.95, 0.65, p);
    const entryAge = t < 0.30 ? (t - 0.05) * 3.0 : null;
    const puddles = [0.16, 0.24, 0.32, 0.40].map((spawnT) => {
      const age = (t - spawnT) * 3.0;
      const spawnP = easeInOut(clamp((spawnT - 0.12) / 0.36, 0, 1));
      return {
        angle: lerp(-0.95, 0.65, spawnP),
        age,
        driftX: Math.max(0, age) * 1.4
      };
    });
    return {
      seatPos: lerp(-0.35, 0.35, p),
      torsoAngle: lerp(-0.50, 0.45, p),
      oarAngle,
      depth: 0.16,
      engaged: true,
      waterDrift: lerp(1.4, 3.6, Math.sin(p * Math.PI * 0.5)),
      wakeAlpha: lerp(0.25, 0.90, p),
      entryRippleAge: entryAge,
      puddles
    };
  }

  if (t < 0.60) {
    const p = easeInOut((t - 0.48) / 0.12);
    const depth = lerp(0.16, -0.14, p);
    const puddles = [0.32, 0.40].map((spawnT) => {
      const age = (t - spawnT) * 3.0;
      const spawnP = easeInOut(clamp((spawnT - 0.12) / 0.36, 0, 1));
      return {
        angle: lerp(-0.95, 0.65, spawnP),
        age,
        driftX: age * 1.4
      };
    });
    return {
      seatPos: 0.35,
      torsoAngle: 0.45,
      oarAngle: 0.65,
      depth,
      engaged: depth > 0.005,
      waterDrift: lerp(3.4, 2.4, p),
      wakeAlpha: lerp(0.90, 0.65, p),
      entryRippleAge: null,
      puddles
    };
  }

  const p = easeInOut((t - 0.60) / 0.40);
  const puddles = [0.40].map((spawnT) => {
    const age = (t - spawnT) * 3.0;
    const spawnP = easeInOut(clamp((spawnT - 0.12) / 0.36, 0, 1));
    return {
      angle: lerp(-0.95, 0.65, spawnP),
      age,
      driftX: age * 1.4
    };
  });
  return {
    seatPos: lerp(0.35, -0.35, p),
    torsoAngle: lerp(0.45, -0.50, p),
    oarAngle: lerp(0.65, -0.95, p),
    depth: -0.14,
    engaged: false,
    waterDrift: lerp(2.4, 1.4, p),
    wakeAlpha: lerp(0.65, 0.25, p),
    entryRippleAge: null,
    puddles
  };
}

function renderFrame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - guideLastTime) / 1000));
  guideLastTime = now;

  if (activeVariant === 'holistic_loop') {
    const elapsed = (now - guideStartTime) % HOLISTIC_LOOP_MS;
    const t = elapsed / HOLISTIC_LOOP_MS;
    const canvas = document.getElementById('stroke-preview-holistic');
    if (canvas) {
      const pose = getHolisticStrokePose(t);
      holisticDrift += pose.waterDrift * dt;
      drawStrokePose(canvas, pose, holisticDrift, {
        cssWidth: 560,
        cssHeight: 200,
        pixelsPerMetre: 34
      });
    }
  } else {
    const elapsed = (now - guideStartTime) % LOOP_MS;
    const t = elapsed / LOOP_MS;

    for (const [id, getPose] of Object.entries(STEP_ANIMATORS)) {
      const canvas = document.getElementById(id);
      if (canvas) {
        const pose = getPose(t);
        drawStrokePose(canvas, pose, pose.waterDrift * t);
      }
    }
  }

  guideRafId = requestAnimationFrame(renderFrame);
}

export function startStrokeGuidePreviews(variant = 'step_by_step') {
  stopStrokeGuidePreviews();
  activeVariant = variant;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  guideStartTime = now;
  guideLastTime = now;
  holisticDrift = 0;
  if (typeof requestAnimationFrame === 'function') {
    guideRafId = requestAnimationFrame(renderFrame);
  }
}

export function stopStrokeGuidePreviews() {
  if (guideRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(guideRafId);
    guideRafId = null;
  }
}
