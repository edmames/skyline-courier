// 3D mail plane renderer (chase view articulated model + cockpit canopy view).

import { computeAircraftBasis } from './flight-model.js';
import { SUN_DIRECTION } from './terrain.js';

const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

function shadeColor(rgb, factor, warmTint = 0) {
  const r = clampByte(rgb[0] * factor + warmTint * 18);
  const g = clampByte(rgb[1] * factor + warmTint * 7);
  const b = clampByte(rgb[2] * (factor * 0.96));
  return `rgb(${r},${g},${b})`;
}

const PALETTE = {
  cream: [247, 237, 214],
  creamBelly: [222, 210, 186],
  crimson: [216, 54, 43],
  crimsonDark: [168, 36, 28],
  gold: [244, 184, 72],
  glass: [118, 216, 242],
  glassLit: [255, 232, 168],
  strut: [84, 92, 102],
  tire: [38, 40, 44],
  prop: [54, 46, 42],
  propTip: [248, 206, 68],
  spinner: [232, 236, 240],
};

function buildAircraftPolygons(plane) {
  const faces = [];
  const ail = plane.aileron * 0.22;
  const elev = plane.elevator * 0.24;
  const rud = plane.rudder * 0.28;

  const pushQuad = (p0, p1, p2, p3, baseRgb, opts = {}) => {
    faces.push({ verts: [p0, p1, p2, p3], baseRgb, ...opts });
  };
  const pushTri = (p0, p1, p2, baseRgb, opts = {}) => {
    faces.push({ verts: [p0, p1, p2], baseRgb, ...opts });
  };

  const st = [
    { z: -4.25, w: 0.12, yt: 0.34, yb: 0.04 },
    { z: -2.4, w: 0.36, yt: 0.52, yb: -0.22 },
    { z: -0.35, w: 0.62, yt: 0.84, yb: -0.44 },
    { z: 1.35, w: 0.66, yt: 0.88, yb: -0.48 },
    { z: 2.25, w: 0.58, yt: 0.44, yb: -0.44 },
    { z: 3.55, w: 0.4, yt: 0.28, yb: -0.28 },
  ];

  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    const isNose = i >= 4;
    const isWindshield = i === 3;
    const topColor = isNose ? PALETTE.crimson : isWindshield ? PALETTE.glass : PALETTE.cream;
    const sideColor = isNose ? PALETTE.crimson : PALETTE.cream;

    pushQuad([-a.w, a.yt, a.z], [a.w, a.yt, a.z], [b.w, b.yt, b.z], [-b.w, b.yt, b.z], topColor, {
      emissive: isWindshield ? 0.28 : 0,
      glass: isWindshield,
    });
    pushQuad([-b.w, b.yb, b.z], [b.w, b.yb, b.z], [a.w, a.yb, a.z], [-a.w, a.yb, a.z], isNose ? PALETTE.crimsonDark : PALETTE.creamBelly);
    pushQuad([a.w, a.yb, a.z], [b.w, b.yb, b.z], [b.w, b.yt, b.z], [a.w, a.yt, a.z], sideColor);
    pushQuad([-b.w, b.yb, b.z], [-a.w, a.yb, a.z], [-a.w, a.yt, a.z], [-b.w, b.yt, b.z], sideColor);
  }

  // Crimson courier cheatlines & lit cabin windows
  for (let i = 0; i < 3; i++) {
    const a = st[i], b = st[i + 1];
    const ymA = (a.yt + a.yb) * 0.52, ymB = (b.yt + b.yb) * 0.52;
    pushQuad([a.w + 0.01, ymA - 0.1, a.z], [b.w + 0.01, ymB - 0.1, b.z], [b.w + 0.01, ymB + 0.11, b.z], [a.w + 0.01, ymA + 0.11, a.z], PALETTE.crimson);
    pushQuad([-b.w - 0.01, ymB - 0.1, b.z], [-a.w - 0.01, ymA - 0.1, a.z], [-a.w - 0.01, ymA + 0.11, a.z], [-b.w - 0.01, ymB + 0.11, b.z], PALETTE.crimson);
  }

  pushQuad([0.65, 0.24, -0.15], [0.67, 0.24, 1.22], [0.67, 0.72, 1.22], [0.65, 0.7, -0.15], PALETTE.glassLit, { emissive: 0.45 });
  pushQuad([-0.67, 0.24, 1.22], [-0.65, 0.24, -0.15], [-0.65, 0.7, -0.15], [-0.67, 0.72, 1.22], PALETTE.glassLit, { emissive: 0.45 });
  pushQuad([-0.46, 0.85, -0.35], [0.46, 0.85, -0.35], [0.5, 0.88, 0.25], [-0.5, 0.88, 0.25], PALETTE.glass, { emissive: 0.3 });

  // Nose cowl & spinner
  pushQuad([-0.4, -0.28, 3.55], [0.4, -0.28, 3.55], [0.4, 0.28, 3.55], [-0.4, 0.28, 3.55], PALETTE.tire);
  const spTip = [0, 0, 4.18], spR = 0.22;
  pushTri([-spR, spR, 3.56], [spR, spR, 3.56], spTip, PALETTE.spinner);
  pushTri([spR, -spR, 3.56], [-spR, -spR, 3.56], spTip, PALETTE.crimson);
  pushTri([spR, spR, 3.56], [spR, -spR, 3.56], spTip, PALETTE.spinner);
  pushTri([-spR, -spR, 3.56], [-spR, spR, 3.56], spTip, PALETTE.crimson);

  // High main wings + crimson leading edge & wingtips + animated ailerons
  const wyTop = 0.96, wyBot = 0.83;
  pushQuad([-4.55, wyTop, 0.15], [4.55, wyTop, 0.15], [4.55, wyTop, 1.55], [-4.55, wyTop, 1.55], PALETTE.cream);
  pushQuad([-4.55, wyBot, 1.55], [4.55, wyBot, 1.55], [4.55, wyBot, 0.15], [-4.55, wyBot, 0.15], PALETTE.creamBelly);
  pushQuad([-4.55, wyTop + 0.005, 1.32], [4.55, wyTop + 0.005, 1.32], [4.55, wyTop + 0.005, 1.62], [-4.55, wyTop + 0.005, 1.62], PALETTE.crimson);
  pushQuad([-4.55, wyBot, 1.62], [4.55, wyBot, 1.62], [4.55, wyTop, 1.62], [-4.55, wyTop, 1.62], PALETTE.crimson);

  pushQuad([4.55, wyTop, 0.18], [5.85, wyTop + 0.07, 0.35], [5.72, wyTop + 0.07, 1.48], [4.55, wyTop, 1.6], PALETTE.crimson);
  pushQuad([4.55, wyBot, 1.6], [5.72, wyBot + 0.07, 1.48], [5.85, wyBot + 0.07, 0.35], [4.55, wyBot, 0.18], PALETTE.crimsonDark);
  pushQuad([-5.85, wyTop + 0.07, 0.35], [-4.55, wyTop, 0.18], [-4.55, wyTop, 1.6], [-5.72, wyTop + 0.07, 1.48], PALETTE.crimson);
  pushQuad([-5.72, wyBot + 0.07, 1.48], [-4.55, wyBot, 1.6], [-4.55, wyBot, 0.18], [-5.85, wyBot + 0.07, 0.35], PALETTE.crimsonDark);

  pushQuad([2.3, wyTop - 0.02, 0.15], [4.45, wyTop - 0.02, 0.18], [4.45, wyTop - 0.02 - ail, -0.22], [2.3, wyTop - 0.02 - ail, -0.22], PALETTE.gold);
  pushQuad([-4.45, wyTop - 0.02, 0.18], [-2.3, wyTop - 0.02, 0.15], [-2.3, wyTop - 0.02 + ail, -0.22], [-4.45, wyTop - 0.02 + ail, -0.22], PALETTE.gold);

  for (const sgn of [-1, 1]) {
    pushQuad([sgn * 0.62, -0.36, 0.85], [sgn * 0.62, -0.36, 1.04], [sgn * 3.15, 0.84, 1.02], [sgn * 3.15, 0.84, 0.84], PALETTE.strut);
    pushQuad([sgn * 0.52, -0.42, 0.96], [sgn * 0.52, -0.42, 1.18], [sgn * 1.28, -1.48, 1.18], [sgn * 1.28, -1.48, 0.96], PALETTE.strut);
    const wx = sgn * 1.32;
    pushQuad([wx, -1.86, 0.72], [wx, -1.86, 1.44], [wx, -1.18, 1.44], [wx, -1.18, 0.72], PALETTE.tire);
    pushQuad([wx + sgn * 0.03, -1.66, 0.94], [wx + sgn * 0.03, -1.66, 1.22], [wx + sgn * 0.03, -1.38, 1.22], [wx + sgn * 0.03, -1.38, 0.94], PALETTE.crimson);
  }

  // Tail assembly (stabilizer, elevator, fin, rudder)
  pushQuad([-1.95, 0.32, -3.95], [1.95, 0.32, -3.95], [1.65, 0.32, -3.28], [-1.65, 0.32, -3.28], PALETTE.cream);
  pushQuad([-1.95, 0.27, -3.28], [1.95, 0.27, -3.28], [1.95, 0.27, -3.95], [-1.95, 0.27, -3.95], PALETTE.creamBelly);
  pushQuad([1.5, 0.33, -3.95], [2.05, 0.34, -3.98], [1.85, 0.34, -3.35], [1.45, 0.33, -3.32], PALETTE.crimson);
  pushQuad([-2.05, 0.34, -3.98], [-1.5, 0.33, -3.95], [-1.45, 0.33, -3.32], [-1.85, 0.34, -3.35], PALETTE.crimson);
  pushQuad([-1.85, 0.31 + elev, -4.35], [1.85, 0.31 + elev, -4.35], [1.85, 0.31, -3.95], [-1.85, 0.31, -3.95], PALETTE.crimson);

  pushQuad([0.03, 0.3, -4.1], [0.03, 0.3, -3.05], [0.02, 1.88, -3.72], [0.02, 1.88, -4.18], PALETTE.cream);
  pushQuad([-0.03, 0.3, -3.05], [-0.03, 0.3, -4.1], [-0.02, 1.88, -4.18], [-0.02, 1.88, -3.72], PALETTE.cream);
  pushQuad([0, 0.34, -4.12], [rud, 0.38, -4.58], [rud * 0.85, 1.84, -4.52], [0, 1.88, -4.18], PALETTE.crimson);
  pushQuad([rud, 0.38, -4.58], [0, 0.34, -4.12], [0, 1.88, -4.18], [rud * 0.85, 1.84, -4.52], PALETTE.crimson);

  // Spinning 3-blade propeller
  const bladeLen = 1.32, w = 0.11;
  for (let b = 0; b < 3; b++) {
    const a = plane.propAngle + (b * Math.PI * 2) / 3;
    const c = Math.cos(a), s = Math.sin(a);
    pushQuad([-s * w, c * w, 3.88], [s * w, -c * w, 3.88], [c * bladeLen * 0.84 + s * w * 0.7, s * bladeLen * 0.84 - c * w * 0.7, 3.9], [c * bladeLen * 0.84 - s * w * 0.7, s * bladeLen * 0.84 + c * w * 0.7, 3.9], PALETTE.prop, { emissive: 0.08 });
    pushQuad([c * bladeLen * 0.84 - s * w * 0.65, s * bladeLen * 0.84 + c * w * 0.65, 3.91], [c * bladeLen * 0.84 + s * w * 0.65, s * bladeLen * 0.84 - c * w * 0.65, 3.91], [c * bladeLen + s * w * 0.45, s * bladeLen - c * w * 0.45, 3.91], [c * bladeLen - s * w * 0.45, s * bladeLen + c * w * 0.45, 3.91], PALETTE.propTip, { emissive: 0.28 });
  }

  return faces;
}

const toWorld = (plane, basis, lx, ly, lz) => ({
  x: plane.x + basis.right.x * lx + basis.up.x * ly + basis.forward.x * lz,
  y: plane.y + basis.right.y * lx + basis.up.y * ly + basis.forward.y * lz,
  z: plane.z + basis.right.z * lx + basis.up.z * ly + basis.forward.z * lz,
});

export function drawMailPlaneChase(ctx, projection, plane, world, worldTime) {
  const basis = computeAircraftBasis(plane);

  // Ground/sea shadow beneath aircraft
  const groundY = Math.max(0.08, world.sampleHeight(plane.x, plane.z));
  const agl = Math.max(0, plane.y - groundY);
  if (agl < 95) {
    const shadowAlpha = Math.max(0.05, 0.34 * (1 - agl / 95));
    const shadowPts = [[0, 3.8], [5.4, 0.9], [1.2, -0.4], [1.8, -4.1], [-1.8, -4.1], [-1.2, -0.4], [-5.4, 0.9]];
    ctx.save();
    ctx.fillStyle = `rgba(8, 22, 30, ${shadowAlpha.toFixed(3)})`;
    ctx.beginPath();
    let started = false;
    const sy = Math.sin(plane.yaw), cy = Math.cos(plane.yaw);
    for (const [lx, lz] of shadowPts) {
      const p = projection.projectPoint(plane.x + cy * lx + sy * lz, groundY + 0.08, plane.z - sy * lx + cy * lz);
      if (!p) continue;
      if (!started) { ctx.moveTo(p.sx, p.sy); started = true; } else ctx.lineTo(p.sx, p.sy);
    }
    if (started) { ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }

  // Wingtip slipstream vapor ribbons
  const ribbonAlpha = Math.min(0.42, Math.max(0.1, (plane.speed - 30) / 85 + Math.abs(plane.roll) * 0.28));
  for (const sgn of [-1, 1]) {
    const tip = toWorld(plane, basis, sgn * 5.78, 0.96, 0.45);
    const p0 = projection.projectPoint(tip.x, tip.y, tip.z);
    const p1 = projection.projectPoint(tip.x - plane.vx * 0.16, tip.y - plane.vy * 0.16 + 0.12, tip.z - plane.vz * 0.16);
    if (p0 && p1) {
      const grad = ctx.createLinearGradient(p0.sx, p0.sy, p1.sx, p1.sy);
      grad.addColorStop(0, `rgba(255, 248, 230, ${ribbonAlpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 248, 230, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(1.5, p0.scale * 0.09);
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();
    }
  }

  const rawFaces = buildAircraftPolygons(plane);
  const projectedFaces = [];

  for (let i = 0; i < rawFaces.length; i++) {
    const face = rawFaces[i];
    const worldVerts = face.verts.map(([lx, ly, lz]) => toWorld(plane, basis, lx, ly, lz));
    const screenVerts = [];
    let czSum = 0, valid = true;

    for (let v = 0; v < worldVerts.length; v++) {
      const p = projection.projectPoint(worldVerts[v].x, worldVerts[v].y, worldVerts[v].z);
      if (!p) { valid = false; break; }
      screenVerts.push(p);
      czSum += p.cz;
    }
    if (!valid) continue;

    const e1x = worldVerts[1].x - worldVerts[0].x, e1y = worldVerts[1].y - worldVerts[0].y, e1z = worldVerts[1].z - worldVerts[0].z;
    const e2x = worldVerts[2].x - worldVerts[0].x, e2y = worldVerts[2].y - worldVerts[0].y, e2z = worldVerts[2].z - worldVerts[0].z;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen; ny /= nLen; nz /= nLen;

    const sunDot = Math.abs(nx * SUN_DIRECTION.x + ny * SUN_DIRECTION.y + nz * SUN_DIRECTION.z);
    const light = Math.min(1.22, 0.56 + 0.16 * ny + sunDot * 0.5 + (face.emissive || 0));

    projectedFaces.push({
      screenVerts,
      cz: czSum / worldVerts.length,
      fill: shadeColor(face.baseRgb, light, sunDot * 0.45),
      glass: Boolean(face.glass),
    });
  }

  projectedFaces.sort((a, b) => b.cz - a.cz);

  if (plane.rpm > 0.12) {
    const propCenter = toWorld(plane, basis, 0, 0, 3.9);
    const propProj = projection.projectPoint(propCenter.x, propCenter.y, propCenter.z);
    if (propProj) {
      const discR = propProj.scale * 1.32;
      ctx.save();
      ctx.beginPath();
      for (let k = 0; k <= 20; k++) {
        const ang = (k / 20) * Math.PI * 2;
        const rim = toWorld(plane, basis, Math.cos(ang) * 1.32, Math.sin(ang) * 1.32, 3.9);
        const rp = projection.projectPoint(rim.x, rim.y, rim.z);
        if (!rp) continue;
        if (k === 0) ctx.moveTo(rp.sx, rp.sy); else ctx.lineTo(rp.sx, rp.sy);
      }
      ctx.closePath();
      const blurGrad = ctx.createRadialGradient(propProj.sx, propProj.sy, discR * 0.18, propProj.sx, propProj.sy, discR);
      blurGrad.addColorStop(0, 'rgba(255, 250, 235, 0.06)');
      blurGrad.addColorStop(0.72, 'rgba(225, 235, 240, 0.04)');
      blurGrad.addColorStop(1, 'rgba(255, 245, 210, 0.10)');
      ctx.fillStyle = blurGrad;
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.05;
  ctx.strokeStyle = 'rgba(34, 28, 26, 0.42)';
  for (let i = 0; i < projectedFaces.length; i++) {
    const f = projectedFaces[i], pts = f.screenVerts;
    ctx.beginPath();
    ctx.moveTo(pts[0].sx, pts[0].sy);
    for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].sx, pts[k].sy);
    ctx.closePath();
    ctx.fillStyle = f.fill;
    ctx.fill();
    ctx.stroke();

    if (f.glass && pts.length === 4) {
      ctx.strokeStyle = 'rgba(255, 252, 236, 0.65)';
      ctx.beginPath();
      ctx.moveTo(pts[0].sx * 0.72 + pts[2].sx * 0.28, pts[0].sy * 0.72 + pts[2].sy * 0.28);
      ctx.lineTo(pts[1].sx * 0.65 + pts[3].sx * 0.35, pts[1].sy * 0.65 + pts[3].sy * 0.35);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34, 28, 26, 0.42)';
    }
  }

  drawNavLight(ctx, projection, toWorld(plane, basis, -5.82, 1.02, 0.85), '#ff3b30', 'rgba(255, 65, 50, 0.45)', 0.24);
  drawNavLight(ctx, projection, toWorld(plane, basis, 5.82, 1.02, 0.85), '#30f274', 'rgba(48, 242, 116, 0.45)', 0.24);
  const strobePulse = 0.55 + 0.45 * Math.max(0, Math.sin(worldTime * 8.5));
  drawNavLight(ctx, projection, toWorld(plane, basis, 0, 1.9, -4.18), '#fffaf0', `rgba(255, 248, 220, ${(0.24 * strobePulse).toFixed(2)})`, 0.06 + strobePulse * 0.03);
}

function drawNavLight(ctx, projection, worldPos, coreColor, glowColor, radiusMeters) {
  const p = projection.projectPoint(worldPos.x, worldPos.y, worldPos.z);
  if (!p) return;
  const r = Math.max(2.0, p.scale * radiusMeters);
  const grad = ctx.createRadialGradient(p.sx, p.sy, r * 0.12, p.sx, p.sy, r * 1.85);
  grad.addColorStop(0, coreColor);
  grad.addColorStop(0.38, glowColor);
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, r * 1.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, Math.max(1.2, r * 0.3), 0, Math.PI * 2);
  ctx.fill();
}

export function drawCockpitOverlay(ctx, width, height, plane) {
  ctx.save();
  const cx = width * 0.5;
  const noseY = height * 0.69 + plane.pitchRate * 14;
  const propR = Math.min(width, height) * 0.22;

  const propGrad = ctx.createRadialGradient(cx, noseY - propR * 0.18, 12, cx, noseY - propR * 0.18, propR);
  propGrad.addColorStop(0, 'rgba(255, 250, 235, 0.10)');
  propGrad.addColorStop(0.8, 'rgba(220, 235, 245, 0.05)');
  propGrad.addColorStop(1, 'rgba(255, 245, 215, 0)');
  ctx.fillStyle = propGrad;
  ctx.beginPath();
  ctx.arc(cx, noseY - propR * 0.18, propR, Math.PI * 1.06, Math.PI * 1.94);
  ctx.fill();

  ctx.strokeStyle = 'rgba(58, 48, 44, 0.38)';
  ctx.lineWidth = 5;
  for (let b = 0; b < 3; b++) {
    const a = plane.propAngle + (b * Math.PI * 2) / 3;
    const bx = cx + Math.cos(a) * propR * 0.92;
    const by = noseY - propR * 0.18 + Math.sin(a) * propR * 0.92;
    if (by < noseY + 24) {
      ctx.beginPath();
      ctx.moveTo(cx, noseY - propR * 0.18);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#c83428';
  ctx.beginPath();
  ctx.moveTo(cx - width * 0.22, height);
  ctx.quadraticCurveTo(cx, noseY - 12, cx + width * 0.22, height);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1b242e';
  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, height * 0.77);
  ctx.quadraticCurveTo(cx, height * 0.71, width, height * 0.77);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#384654';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(width * 0.08, height * 0.76);
  ctx.lineTo(width * 0.17, 0);
  ctx.moveTo(width * 0.92, height * 0.76);
  ctx.lineTo(width * 0.83, 0);
  ctx.moveTo(cx, height * 0.725);
  ctx.lineTo(cx, 0);
  ctx.stroke();

  ctx.fillStyle = '#25313d';
  ctx.fillRect(0, 0, width, 22);
  ctx.restore();
}
